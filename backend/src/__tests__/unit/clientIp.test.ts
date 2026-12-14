import { signClientIp, signedClientIp } from "../../utils/clientIp";

const SECRET = "a".repeat(32);
const req = (headers: Record<string, string>) => ({ get: (h: string) => headers[h.toLowerCase()] }) as any;

describe("signed client IP", () => {
  it("accepts an IP signed with the shared secret", () => {
    const ip = "203.0.113.7";
    expect(signedClientIp(req({ "x-wsm-client-ip": ip, "x-wsm-client-sig": signClientIp(ip, SECRET) }), SECRET)).toBe(ip);
  });

  it("ignores a missing, forged or malformed IP", () => {
    const ip = "203.0.113.7";
    expect(signedClientIp(req({}), SECRET)).toBeNull();
    expect(signedClientIp(req({ "x-wsm-client-ip": ip, "x-wsm-client-sig": signClientIp(ip, "b".repeat(32)) }), SECRET)).toBeNull();
    expect(signedClientIp(req({ "x-wsm-client-ip": "not-an-ip", "x-wsm-client-sig": signClientIp("not-an-ip", SECRET) }), SECRET)).toBeNull();
    expect(signedClientIp(req({ "x-wsm-client-ip": ip, "x-wsm-client-sig": "zz" }), SECRET)).toBeNull();
  });
});
