export type Field = [number, string | number | bigint | boolean | Uint8Array | Field[]];
type Raw = bigint | Uint8Array;

export function encode(fields: Field[]): Uint8Array {
  const out: number[] = [];
  const varint = (v: bigint) => {
    for (; v > 0x7fn; v >>= 7n) out.push(Number(v & 0x7fn) | 0x80);
    out.push(Number(v));
  };
  for (const [n, v] of fields) {
    if (typeof v === "string" || v instanceof Uint8Array || Array.isArray(v)) {
      const bytes = typeof v === "string" ? new TextEncoder().encode(v) : Array.isArray(v) ? encode(v) : v;
      varint(BigInt((n << 3) | 2));
      varint(BigInt(bytes.length));
      for (const b of bytes) out.push(b);
    } else {
      varint(BigInt(n << 3));
      varint(BigInt.asUintN(64, BigInt(v)));
    }
  }
  return Uint8Array.from(out);
}

function decode(buf: Uint8Array): Map<number, Raw[]> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const fields = new Map<number, Raw[]>();
  let i = 0;
  const varint = () => {
    let v = 0n;
    let b: number;
    let shift = 0n;
    do {
      if (i >= buf.length) throw new Error("truncated protobuf");
      b = buf[i++]!;
      v |= BigInt(b & 0x7f) << shift;
      shift += 7n;
    } while (b & 0x80);
    return v;
  };
  const field = (): [number, number, Raw | undefined] => {
    const key = Number(varint());
    const n = key >>> 3;
    const wire = key & 7;
    switch (wire) {
      case 0:
        return [n, wire, varint()];
      case 1:
        i += 8;
        return [n, wire, view.getBigUint64(i - 8, true)];
      case 2: {
        const len = Number(varint());
        i += len;
        return [n, wire, buf.subarray(i - len, i)];
      }
      case 3:
        while (field()[1] !== 4);
        return [n, wire, undefined];
      case 4:
        return [n, wire, undefined];
      case 5:
        i += 4;
        return [n, wire, BigInt(view.getUint32(i - 4, true))];
      default:
        throw new Error(`unsupported protobuf wire type ${wire}`);
    }
  };
  while (i < buf.length) {
    const [n, , value] = field();
    if (value !== undefined) fields.set(n, [...(fields.get(n) ?? []), value]);
  }
  if (i > buf.length) throw new Error("truncated protobuf");
  return fields;
}

export function get(buf: Uint8Array, ...path: number[]): Raw | undefined {
  let value: Raw | undefined = buf;
  for (const n of path) {
    if (!(value instanceof Uint8Array)) return undefined;
    value = decode(value).get(n)?.at(-1);
  }
  return value;
}

export function all(buf: Uint8Array, ...path: number[]): Uint8Array[] {
  const parent = get(buf, ...path.slice(0, -1));
  if (!(parent instanceof Uint8Array)) return [];
  return (decode(parent).get(path.at(-1)!) ?? []).filter((v) => v instanceof Uint8Array);
}

export function int(buf: Uint8Array, ...path: number[]): bigint | undefined {
  const value = get(buf, ...path);
  return typeof value === "bigint" ? value : undefined;
}

export function str(buf: Uint8Array, ...path: number[]): string | undefined {
  const value = get(buf, ...path);
  return value instanceof Uint8Array ? new TextDecoder().decode(value) : undefined;
}
