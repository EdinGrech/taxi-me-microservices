import { StatusCodes } from "http-status-codes";
import { LocationModel } from "./locationModel";
import { ServiceResponse } from "@/common/models/serviceResponse";
import { env } from "@/common/utils/envConfig";
import { logger } from "@/server";

export class LocationService {
  async addLocation(userId: string, data: any) {
    try {
      const location = await LocationModel.create({ ...data, userId });
      return ServiceResponse.success("Location added successfully", location, StatusCodes.CREATED);
    } catch (error) {
      return ServiceResponse.failure("Failed to add location", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getLocations(userId: string) {
    try {
      const locations = await LocationModel.find({ userId });
      return ServiceResponse.success("Locations retrieved", locations);
    } catch (error) {
      return ServiceResponse.failure("Failed to get locations", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async removeLocation(userId: string, locationId: string) {
    try {
      const result = await LocationModel.findOneAndDelete({ _id: locationId, userId });
      if (!result) return ServiceResponse.failure("Location not found", null, StatusCodes.NOT_FOUND);
      return ServiceResponse.success("Location removed successfully", null);
    } catch (error) {
      return ServiceResponse.failure("Failed to remove location", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async updateLocation(userId: string, locationId: string, data: any) {
    try {
      const location = await LocationModel.findOneAndUpdate({ _id: locationId, userId }, data, { new: true });
      if (!location) return ServiceResponse.failure("Location not found", null, StatusCodes.NOT_FOUND);
      return ServiceResponse.success("Location updated successfully", location);
    } catch (error) {
      return ServiceResponse.failure("Failed to update location", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getWeather(userId: string, locationId: string) {
    try {
      const location = await LocationModel.findOne({ _id: locationId, userId });
      if (!location) return ServiceResponse.failure("Location not found", null, StatusCodes.NOT_FOUND);

      let weatherData;
      
      if (!env.RAPID_API_KEY || env.RAPID_API_KEY === "your_rapidapi_key_here") {
        logger.info(`Simulating 3-day weather forecast fetch for ${location.address}`);
        weatherData = {
          location: location.address,
          temp_c: Math.floor(Math.random() * (35 - 10 + 1) + 10),
          condition: "Sunny",
          forecast: [
            { day: "Today", temp: 22, condition: "Sunny" },
            { day: "Tomorrow", temp: 24, condition: "Partly Cloudy" },
            { day: "Day after", temp: 19, condition: "Chance of Showers" }
          ]
        };
      } else {
        const response = await fetch(`https://weatherapi-com.p.rapidapi.com/forecast.json?q=${encodeURIComponent(location.address)}&days=3`, {
          headers: {
            'x-rapidapi-key': env.RAPID_API_KEY,
            'x-rapidapi-host': 'weatherapi-com.p.rapidapi.com'
          }
        });
        const apiData = await response.json();
        const forecastDays = apiData.forecast?.forecastday || [];
        
        weatherData = {
          location: apiData.location?.name || location.address,
          temp_c: apiData.current?.temp_c || 20,
          condition: apiData.current?.condition?.text || "Unknown",
          forecast: forecastDays.map((fd: any) => ({
            day: new Date(fd.date).toLocaleDateString("en-US", { weekday: "short" }),
            temp: fd.day?.avgtemp_c || 20,
            condition: fd.day?.condition?.text || "Unknown"
          }))
        };
      }

      return ServiceResponse.success("Weather retrieved", weatherData);
    } catch (error) {
      logger.error(`Weather API error: ${(error as Error).message}`);
      return ServiceResponse.failure("Failed to retrieve weather", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }
}

export const locationService = new LocationService();