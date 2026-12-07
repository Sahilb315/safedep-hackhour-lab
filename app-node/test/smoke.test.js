const test = require("node:test");
const assert = require("node:assert");

test("express loads", () => {
  const express = require("express");
  assert.strictEqual(typeof express, "function");
});
