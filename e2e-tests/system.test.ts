import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";

const GATEWAY_URL = "http://localhost:8080";

interface AuthUser {
  id: string;
  firstName: string;
  surname: string;
  email: string;
}

interface AuthResponseObject {
  user: AuthUser;
  token: string;
}

interface ServiceEnvelope<T> {
  success: boolean;
  message: string;
  responseObject: T;
  statusCode: number;
}

interface LocationResponseObject {
  _id: string;
  userId: string;
  name: string;
  address: string;
  createdAt: string;
  updatedAt: string;
}

interface WeatherResponseObject {
  location: string;
  temp_c: number;
  condition: string;
}

interface FareEstimateResponseObject {
  estimatedPrice: number;
}

interface BookingResponseObject {
  _id: string;
  userId: string;
  startLocation: string;
  endLocation: string;
  dateTime: string;
  passengers: number;
  cabType: "Economic" | "Premium" | "Executive";
  status: "current" | "past";
  createdAt: string;
  updatedAt: string;
}

interface PaymentResponseObject {
  _id: string;
  userId: string;
  bookingId: string;
  amount: number;
  cabType: "Economic" | "Premium" | "Executive";
  status: string;
  createdAt: string;
  updatedAt: string;
}

interface NotificationResponseObject {
  id: string;
  message: string;
  read: boolean;
  createdAt: string;
}

describe("Taxi-Me Microservices E2E Integration Suite", () => {
  let token: string;
  let userId: string;
  let testEmail: string;
  let savedLocationId: string;
  let firstBookingId: string;

  beforeAll(() => {
    testEmail = `testuser_${Date.now()}@example.com`;
  });

  // --- TASK 1 & GATEWAY AUTHENTICATION ---
  it("should successfully register a new user account through the Gateway", async () => {
    const res = await request(GATEWAY_URL)
      .post("/api/customer/register")
      .set("x-bypass-rate-limit", "true")
      .send({
        firstName: "Jane",
        surname: "Doe",
        email: testEmail,
        password: "securePassword123",
      });

    expect(res.status).toBe(201);
    
    const body = res.body as ServiceEnvelope<AuthResponseObject>;
    expect(body.success).toBe(true);
    expect(body.responseObject.token).toBeDefined();
    expect(body.responseObject.user.email).toBe(testEmail);
    
    token = body.responseObject.token;
    userId = body.responseObject.user.id;
  });

  it("should block unauthorized access to protected profile route", async () => {
    const res = await request(GATEWAY_URL)
      .get("/api/customer/profile")
      .set("x-bypass-rate-limit", "true");
    expect(res.status).toBe(401);
  });

  it("should resolve user profile using injected token gateway auth headers", async () => {
    const res = await request(GATEWAY_URL)
      .get("/api/customer/profile")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    
    const body = res.body as ServiceEnvelope<AuthUser>;
    expect(body.responseObject.id).toBe(userId);
    expect(body.responseObject.email).toBe(testEmail);
  });

  // --- TASK 4: LOCATION SERVICE & WEATHER API Integration ---
  it("should save a pickup location and retrieve it", async () => {
    const createLoc = await request(GATEWAY_URL)
      .post("/api/location")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Valletta Waterfront",
        address: "Valletta, Malta",
      });

    expect(createLoc.status).toBe(201);
    
    const createBody = createLoc.body as ServiceEnvelope<LocationResponseObject>;
    expect(createBody.responseObject._id).toBeDefined();
    savedLocationId = createBody.responseObject._id;

    const listLocs = await request(GATEWAY_URL)
      .get("/api/location")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(listLocs.status).toBe(200);
    
    const listBody = listLocs.body as ServiceEnvelope<LocationResponseObject[]>;
    expect(listBody.responseObject.length).toBeGreaterThanOrEqual(1);
  });

  it("should retrieve weather forecasts for saved locations (mocked or real)", async () => {
    const res = await request(GATEWAY_URL)
      .get(`/api/location/${savedLocationId}/weather`)
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    
    const body = res.body as ServiceEnvelope<WeatherResponseObject>;
    expect(body.responseObject.location).toContain("Valletta");
    expect(body.responseObject.temp_c).toBeDefined();
    expect(body.responseObject.condition).toBeDefined();
  });

  // --- TASK 3: FARE ESTIMATION ---
  it("should estimate a fare with cab, daytime, and passenger multipliers", async () => {
    const res = await request(GATEWAY_URL)
      .post("/api/fair-calculator/estimate")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        startLocation: "Valletta",
        endLocation: "Sliema",
        dateTime: new Date().toISOString(),
        passengers: 2,
        cabType: "Premium",
      });

    expect(res.status).toBe(200);
    
    const body = res.body as ServiceEnvelope<FareEstimateResponseObject>;
    expect(body.responseObject.estimatedPrice).toBeDefined();
    expect(typeof body.responseObject.estimatedPrice).toBe("number");
  });

  // --- TASK 2 & TASK 3: BOOKINGS AND PAYMENTS ---
  it("should create a booking and process its payment", async () => {
    // 1. Create Booking
    const bookingRes = await request(GATEWAY_URL)
      .post("/api/booking")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        startLocation: "Valletta Waterfront",
        endLocation: "Luqa Airport",
        dateTime: new Date().toISOString(),
        passengers: 3,
        cabType: "Premium",
      });

    expect(bookingRes.status).toBe(201);
    
    const bookingBody = bookingRes.body as ServiceEnvelope<BookingResponseObject>;
    expect(bookingBody.responseObject._id).toBeDefined();
    firstBookingId = bookingBody.responseObject._id;

    // 2. Process Payment
    const paymentRes = await request(GATEWAY_URL)
      .post("/api/payment/pay")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        bookingId: firstBookingId,
        startLocation: "Valletta Waterfront",
        endLocation: "Luqa Airport",
        dateTime: new Date().toISOString(),
        passengers: 3,
        cabType: "Premium",
      });

    expect(paymentRes.status).toBe(201);
    
    const paymentBody = paymentRes.body as ServiceEnvelope<PaymentResponseObject>;
    expect(paymentBody.responseObject.amount).toBeDefined();
    expect(paymentBody.responseObject.status).toBe("completed");
  });

  // --- ADDITIONAL CRUD ENDPOINTS COVERAGE ---
  it("should retrieve current and past bookings for the authenticated user", async () => {
    const currentRes = await request(GATEWAY_URL)
      .get("/api/booking/current")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(currentRes.status).toBe(200);
    
    const currentBody = currentRes.body as ServiceEnvelope<BookingResponseObject[]>;
    expect(Array.isArray(currentBody.responseObject)).toBe(true);

    const pastRes = await request(GATEWAY_URL)
      .get("/api/booking/past")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(pastRes.status).toBe(200);
    
    const pastBody = pastRes.body as ServiceEnvelope<BookingResponseObject[]>;
    expect(Array.isArray(pastBody.responseObject)).toBe(true);
  });

  it("should retrieve payment history for the authenticated user", async () => {
    const res = await request(GATEWAY_URL)
      .get("/api/payment/history")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    
    const body = res.body as ServiceEnvelope<PaymentResponseObject[]>;
    expect(Array.isArray(body.responseObject)).toBe(true);
    expect(body.responseObject.length).toBeGreaterThanOrEqual(1);
  });

  it("should update and subsequently delete a favorite pickup location", async () => {
    const updateRes = await request(GATEWAY_URL)
      .put(`/api/location/${savedLocationId}`)
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Updated Valletta Waterfront",
        address: "Floriana, Malta",
      });

    expect(updateRes.status).toBe(200);
    
    const updateBody = updateRes.body as ServiceEnvelope<LocationResponseObject>;
    expect(updateBody.responseObject.name).toBe("Updated Valletta Waterfront");

    const deleteRes = await request(GATEWAY_URL)
      .delete(`/api/location/${savedLocationId}`)
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(deleteRes.status).toBe(200);
    
    const deleteBody = deleteRes.body as ServiceEnvelope<null>;
    expect(deleteBody.success).toBe(true);
  });

  // --- TASK 5: EVENT-DRIVEN DISCOUNTS (NATS EVENT INTEGRATION) ---
  it("should trigger a discount unlocked event and create a notification after 3 bookings", async () => {
    // Booking 2
    await request(GATEWAY_URL)
      .post("/api/booking")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        startLocation: "Location A",
        endLocation: "Location B",
        dateTime: new Date().toISOString(),
        passengers: 1,
        cabType: "Economic",
      });

    // Booking 3 (Triggers NATS discount logic)
    await request(GATEWAY_URL)
      .post("/api/booking")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        startLocation: "Location A",
        endLocation: "Location B",
        dateTime: new Date().toISOString(),
        passengers: 1,
        cabType: "Economic",
      });

    // Wait for async NATS propagation
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const inboxRes = await request(GATEWAY_URL)
      .get("/api/customer/inbox")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`);

    expect(inboxRes.status).toBe(200);
    
    const inboxBody = inboxRes.body as ServiceEnvelope<NotificationResponseObject[]>;
    const notifications = inboxBody.responseObject;
    
    const discountNotification = notifications.find((n) =>
      n.message.includes("completed 3 bookings") || n.message.includes("discount")
    );
    expect(discountNotification).toBeDefined();

    const estimateWithDiscount = await request(GATEWAY_URL)
      .post("/api/payment/estimate")
      .set("x-bypass-rate-limit", "true")
      .set("Authorization", `Bearer ${token}`)
      .send({
        startLocation: "Location A",
        endLocation: "Location B",
        dateTime: new Date().toISOString(),
        passengers: 1,
        cabType: "Economic",
      });

    expect(estimateWithDiscount.status).toBe(200);
    
    const estimateBody = estimateWithDiscount.body as ServiceEnvelope<FareEstimateResponseObject>;
    expect(estimateBody.responseObject.estimatedPrice).toBeDefined();
  });
});