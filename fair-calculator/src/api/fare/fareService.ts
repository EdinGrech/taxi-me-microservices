import { StatusCodes } from "http-status-codes";
import { FairDiscountModel } from "./fareModel";
import { ServiceResponse } from "@/common/models/serviceResponse";
import { logger } from "@/server";
import { env } from "@/common/utils/envConfig";

export class FareService {
  private async geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
    const coordsMatch = address.trim().match(/^([-+]?\d+(?:\.\d+)?),\s*([-+]?\d+(?:\.\d+)?)$/);
    if (coordsMatch) {
      return {
        lat: parseFloat(coordsMatch[1]),
        lng: parseFloat(coordsMatch[2])
      };
    }

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`, {
        headers: {
          'User-Agent': 'TaxiMe-Fair-Calculator/1.0.0'
        }
      });
      if (response.ok) {
        const data = await response.json();
        if (data && data.length > 0) {
          return {
            lat: parseFloat(data[0].lat),
            lng: parseFloat(data[0].lon)
          };
        }
      }
    } catch (error) {
      logger.warn(`Failed to geocode address "${address}": ${(error as Error).message}`);
    }

    return null;
  }

  private async getExternalFare(start: string, end: string): Promise<number> {
    if (!env.RAPID_API_KEY || env.RAPID_API_KEY === "your_rapidapi_key_here") {
      logger.info(`Simulating external taxi fare from ${start} to ${end}`);
      return Math.floor(Math.random() * (30 - 10 + 1) + 10);
    }

    const origin = await this.geocodeAddress(start);
    const destination = await this.geocodeAddress(end);

    if (!origin || !destination) {
      throw new Error(`Could not resolve valid coordinates for start "${start}" or end "${end}" locations.`);
    }

    try {
      // Correct RapidAPI endpoint: /search-geo
      const url = `https://taxi-fare-calculator.p.rapidapi.com/search-geo?dep_lat=${origin.lat}&dep_lng=${origin.lng}&arr_lat=${destination.lat}&arr_lng=${destination.lng}`;
      const response = await fetch(url, {
        headers: {
          'x-rapidapi-key': env.RAPID_API_KEY,
          'x-rapidapi-host': 'taxi-fare-calculator.p.rapidapi.com'
        }
      });
      
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`RapidAPI responded with status code ${response.status}: ${errText}`);
      }

      const data = await response.json();
      
      const fares = data?.journey?.fares;
      if (!fares || !Array.isArray(fares) || fares.length === 0) {
        throw new Error(`RapidAPI response lacks active fares list. Response: ${JSON.stringify(data)}`);
      }

      // Identify first valid numerical fare (ignoring "n/a" entries)
      let selectedFarePrice: number | null = null;
      for (const fare of fares) {
        if (fare.price_in_cents !== undefined && fare.price_in_cents !== null) {
          if (typeof fare.price_in_cents === 'number') {
            selectedFarePrice = fare.price_in_cents;
            break;
          } else if (typeof fare.price_in_cents === 'string') {
            const parsed = parseInt(fare.price_in_cents, 10);
            if (!isNaN(parsed)) {
              selectedFarePrice = parsed;
              break;
            }
          }
        }
      }

      if (selectedFarePrice === null) {
        throw new Error(`RapidAPI returned fares list, but no valid numerical entries were found for price_in_cents.`);
      }

      // Convert cents to standard currency units (e.g., Euros/Dollars)
      return selectedFarePrice / 100;
    } catch (error) {
      logger.error(`External Fare API transaction failed: ${(error as Error).message}`);
      throw error;
    }
  }

  async estimateFare(userId: string, data: any) {
    try {
      const baseFare = await this.getExternalFare(data.startLocation, data.endLocation);

      // Cab Multiplier
      let cabMultiplier = 1;
      if (data.cabType === "Premium") cabMultiplier = 1.2;
      if (data.cabType === "Executive") cabMultiplier = 1.4;

      // Daytime Multiplier (12:00 AM - 8:00 AM)
      const hour = new Date(data.dateTime).getHours();
      const daytimeMultiplier = (hour >= 0 && hour < 8) ? 1.2 : 1;

      // Passengers Multiplier
      let passengersMultiplier = 1;
      if (data.passengers >= 5 && data.passengers <= 8) {
        passengersMultiplier = 2;
      } else if (data.passengers > 8) {
        return ServiceResponse.failure("Passenger counts over 8 are not permitted", null, StatusCodes.BAD_REQUEST);
      }

      // Discount Multiplier (20% off)
      let discountMultiplier = 1;
      const discountRecord = await FairDiscountModel.findOne({ userId });
      if (discountRecord && discountRecord.hasDiscount) {
        discountMultiplier = 0.8;
      }

      const total = baseFare * cabMultiplier * daytimeMultiplier * passengersMultiplier * discountMultiplier;
      const estimatedPrice = Number(total.toFixed(2));

      return ServiceResponse.success("Fare estimated successfully", { estimatedPrice });
    } catch (error) {
      logger.error(`Error calculating fare: ${(error as Error).message}`);
      return ServiceResponse.failure(`Failed to estimate fare: ${(error as Error).message}`, null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }
}

export const fareService = new FareService();