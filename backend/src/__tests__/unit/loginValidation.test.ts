import express from "express";
import request from "supertest";
import { validateRequest } from "../../middleware/validateRequest";

// The login route validates its body before the controller queries the database.
const app = express();
app.use(express.json());
app.post("/login", validateRequest("loginSchema"), (_req, res) => res.status(204).end());

describe("login body validation", () => {
  it.each([
    ["no body", {}],
    ["missing email", { password: "x" }],
    ["missing password", { email: "a@example.test" }],
    ["empty password", { email: "a@example.test", password: "" }],
    ["not an email", { email: "nope", password: "x" }],
  ])("rejects %s with 400", async (_name, body) => {
    const res = await request(app).post("/login").send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
  });

  it("lets a well-formed login through", async () => {
    const res = await request(app).post("/login").send({ email: "a@example.test", password: "x" });
    expect(res.status).toBe(204);
  });
});
