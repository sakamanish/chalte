import assert from "node:assert/strict";
import test from "node:test";

import { sendOtpViaTwoFactor, verifyOtpViaTwoFactor } from "../functions/lib/twofactor.js";

const API_KEY = "test-api-key";
const BASE_URL = "https://2factor.in";

function fakeFetch(calls, payload, status = 200) {
  return async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };
}

test("sendOtp calls the SMS AUTOGEN endpoint with the OTP1 template", async () => {
  const calls = [];
  const sessionId = await sendOtpViaTwoFactor({
    apiKey: API_KEY,
    phone: "+919876543210",
    baseUrl: BASE_URL,
    fetchImpl: fakeFetch(calls, { Status: "Success", Details: "session-abc-123456" }),
  });

  assert.equal(sessionId, "session-abc-123456");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${BASE_URL}/API/V1/${API_KEY}/SMS/919876543210/AUTOGEN/OTP1`);
  assert.equal(calls[0].init.method, "GET");
  assert.ok(!calls[0].url.includes("/VOICE/"));
  assert.ok(!calls[0].url.includes("CHALTEOTP"));
});

test("sendOtp formats the phone number without the leading plus", async () => {
  const calls = [];
  await sendOtpViaTwoFactor({
    apiKey: API_KEY,
    phone: "+918812345678",
    baseUrl: BASE_URL,
    fetchImpl: fakeFetch(calls, { Status: "Success", Details: "session-abc-123456" }),
  });

  assert.ok(calls[0].url.includes("/SMS/918812345678/AUTOGEN/OTP1"));
  assert.ok(!calls[0].url.includes("+91"));
});

test("sendOtp ignores TWOFACTOR_OTP_TEMPLATE if the variable is still set", async () => {
  const previous = process.env.TWOFACTOR_OTP_TEMPLATE;
  process.env.TWOFACTOR_OTP_TEMPLATE = "CHALTEOTP";
  try {
    const calls = [];
    await sendOtpViaTwoFactor({
      apiKey: API_KEY,
      phone: "+919876543210",
      baseUrl: BASE_URL,
      fetchImpl: fakeFetch(calls, { Status: "Success", Details: "session-abc-123456" }),
    });
    assert.equal(calls[0].url, `${BASE_URL}/API/V1/${API_KEY}/SMS/919876543210/AUTOGEN/OTP1`);
    assert.ok(!calls[0].url.includes("CHALTEOTP"));
  } finally {
    if (previous === undefined) {
      delete process.env.TWOFACTOR_OTP_TEMPLATE;
    } else {
      process.env.TWOFACTOR_OTP_TEMPLATE = previous;
    }
  }
});

test("sendOtp rejects a provider error without exposing the API key", async () => {
  const calls = [];
  await assert.rejects(
    sendOtpViaTwoFactor({
      apiKey: API_KEY,
      phone: "+919876543210",
      baseUrl: BASE_URL,
      fetchImpl: fakeFetch(calls, { Status: "Error", Details: "Template not found" }),
    }),
    (error) => {
      assert.equal(error.code, "provider_rejected");
      assert.ok(!String(error.message).includes(API_KEY));
      return true;
    },
  );
});

test("sendOtp rejects an HTTP error without exposing the API key", async () => {
  const calls = [];
  await assert.rejects(
    sendOtpViaTwoFactor({
      apiKey: API_KEY,
      phone: "+919876543210",
      baseUrl: BASE_URL,
      fetchImpl: fakeFetch(calls, { Status: "Error" }, 401),
    }),
    (error) => {
      assert.equal(error.code, "bad_response");
      assert.ok(!String(error.message).includes(API_KEY));
      return true;
    },
  );
});

test("verifyOtp keeps the SMS VERIFY flow unchanged", async () => {
  const calls = [];
  const result = await verifyOtpViaTwoFactor({
    apiKey: API_KEY,
    sessionId: "session-abc-123456",
    code: "123456",
    baseUrl: BASE_URL,
    fetchImpl: fakeFetch(calls, { Status: "Success", Details: "OTP Matched" }),
  });

  assert.deepEqual(result, { status: "matched" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${BASE_URL}/API/V1/${API_KEY}/SMS/VERIFY/session-abc-123456/123456`);
  assert.equal(calls[0].init.method, "GET");
});
