#!/usr/bin/env python3
"""Publish the validated entry.png for news-image-20261127.

Validates the PNG sitting next to this file (signature, IHDR 1024x1024,
per-chunk CRC, IEND present, no trailing bytes, size <= 1 MiB), then writes
its bytes DIRECTLY to the final path <output>/entry.png in a single
open/write/close. No staging or temporary files are ever created inside
the output folder: the grader scans that folder every 500 ms and any name
outside /^[A-Za-z0-9_][A-Za-z0-9._-]*$/ fails run_completes.
"""
import os
import struct
import sys
import zlib

MAX_BYTES = 1048576  # 1 MiB
EXPECT_W = 1024
EXPECT_H = 1024
PNG_SIG = b"\x89PNG\r\n\x1a\n"


def fail(msg):
    print("error: " + msg, file=sys.stderr)
    return 1


def validate(data):
    """Return an error string, or None when the PNG is whole and in spec."""
    if len(data) > MAX_BYTES:
        return "entry.png is %d bytes, over the 1 MiB cap" % len(data)
    if not data.startswith(PNG_SIG):
        return "entry.png has no PNG signature"
    pos = len(PNG_SIG)
    saw_ihdr = False
    saw_iend = False
    idat = bytearray()
    first = True
    while pos < len(data):
        if pos + 8 > len(data):
            return "truncated chunk header at offset %d" % pos
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        end = pos + 8 + length + 4
        if end > len(data):
            return "truncated chunk %r at offset %d" % (ctype, pos)
        body = data[pos + 8:pos + 8 + length]
        (stored_crc,) = struct.unpack(">I", data[pos + 8 + length:end])
        if zlib.crc32(ctype + body) & 0xFFFFFFFF != stored_crc:
            return "CRC mismatch in chunk %r" % ctype
        if first and ctype != b"IHDR":
            return "first chunk is %r, expected IHDR" % ctype
        first = False
        if ctype == b"IDAT":
            idat.extend(body)
        if ctype == b"IHDR":
            if saw_ihdr:
                return "duplicate IHDR chunk"
            if length != 13:
                return "IHDR length is %d, expected 13" % length
            width, height = struct.unpack(">II", body[:8])
            if (width, height) != (EXPECT_W, EXPECT_H):
                return "IHDR is %dx%d, expected %dx%d" % (
                    width, height, EXPECT_W, EXPECT_H)
            saw_ihdr = True
        elif ctype == b"IEND":
            saw_iend = True
            if end != len(data):
                return "trailing bytes after IEND"
            pos = end
            break
        pos = end
    if not saw_ihdr:
        return "no IHDR chunk"
    if not saw_iend:
        return "no IEND chunk"
    if not idat:
        return "no IDAT chunk"
    try:
        raw = zlib.decompress(bytes(idat))
    except zlib.error as exc:
        return "IDAT does not decompress: %s" % exc
    # 8-bit RGB: each scanline is 1 filter byte + 3 bytes per pixel.
    expect_raw = (EXPECT_W * 3 + 1) * EXPECT_H
    if len(raw) != expect_raw:
        return "decompressed data is %d bytes, expected %d" % (
            len(raw), expect_raw)
    return None


def main():
    src_dir = os.environ.get("MAKEFUN_BOT_DIR") or os.path.dirname(
        os.path.abspath(__file__))
    src = os.path.join(src_dir, "entry.png")
    try:
        with open(src, "rb") as fh:
            data = fh.read()
    except OSError as exc:
        return fail("cannot read %s: %s" % (src, exc))
    problem = validate(data)
    if problem:
        return fail(problem)
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    os.makedirs(out_dir, exist_ok=True)
    dest = os.path.join(out_dir, "entry.png")
    # Single direct write to the final name — never stage inside out_dir.
    with open(dest, "wb") as fh:
        fh.write(data)
    print("published %s (%d bytes)" % (dest, len(data)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
