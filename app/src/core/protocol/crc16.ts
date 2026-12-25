/**
 * File checksum used by the watch for face transfers:
 * CRC-16, polynomial 0x1021, initial value 0xFEEA, MSB first, no reflection, no final xor.
 */
export function crc16(data: Uint8Array): number {
  let crc = 0xfeea;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}
