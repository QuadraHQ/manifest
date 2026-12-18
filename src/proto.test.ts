import { expect, test } from "bun:test";
import { decode, encode, get, int, str } from "./proto";

test("encodes the protobuf spec examples", () => {
  expect([...encode([[1, 150]])]).toEqual([0x08, 0x96, 0x01]);
  expect([...encode([[2, "testing"]])]).toEqual([0x12, 0x07, 0x74, 0x65, 0x73, 0x74, 0x69, 0x6e, 0x67]);
});

test("round-trips scalars, strings, bytes, nested and repeated fields", () => {
  const buf = encode([
    [1, 0],
    [2, 2n ** 63n + 5n],
    [3, -1],
    [4, true],
    [5, "héllo"],
    [6, new Uint8Array([0, 255])],
    [7, [[1, [[3, 42n]]], [2, "deep"]]],
    [8, "a"],
    [8, "b"],
  ]);
  expect(int(buf, 1)).toBe(0n);
  expect(int(buf, 2)).toBe(2n ** 63n + 5n);
  expect(int(buf, 3)).toBe(2n ** 64n - 1n);
  expect(int(buf, 4)).toBe(1n);
  expect(str(buf, 5)).toBe("héllo");
  expect([...(get(buf, 6) as Uint8Array)]).toEqual([0, 255]);
  expect(int(buf, 7, 1, 3)).toBe(42n);
  expect(str(buf, 7, 2)).toBe("deep");
  expect(decode(buf).get(8)!.map((v) => new TextDecoder().decode(v as Uint8Array))).toEqual(["a", "b"]);
  expect(get(buf, 99)).toBeUndefined();
});

test("reads fixed64 and skips groups", () => {
  // field 7 fixed64 = 0x0102030405060708, field 2 group { field 3 varint 1 }, field 12 "x"
  const buf = Uint8Array.from([
    0x39, 0x08, 0x07, 0x06, 0x05, 0x04, 0x03, 0x02, 0x01,
    0x13, 0x18, 0x01, 0x14,
    0x62, 0x01, 0x78,
  ]);
  expect(int(buf, 7)).toBe(0x0102030405060708n);
  expect(decode(buf).has(2)).toBe(false);
  expect(str(buf, 12)).toBe("x");
});

test("rejects truncated input", () => {
  expect(() => decode(Uint8Array.from([0x12, 0x05, 0x61]))).toThrow();
  expect(() => decode(Uint8Array.from([0x08, 0x96]))).toThrow();
});
