/* global TTY, out, err */
// Linked in clingo.js (--post-js): the output goes to `print` and `printErr` by lines, instead of one call for each byte.
TTY.stream_ops.write = (stream, buffer, offset, length) => {
    const { tty } = stream;
    const print = tty.ops === TTY.default_tty1_ops ? err : out;
    const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset + offset, length);
    const end = bytes.lastIndexOf(10);
    if (end >= 0) {
        const text = (tty.line ?? '') + (tty.decoder ??= new TextDecoder()).decode(bytes.subarray(0, end), { stream: true });
        tty.line = '';
        tty.decoder.decode();       // the line is over: no character continues after it
        text.split('\n').forEach((line) => print(line));
    }
    // a character can be in two pieces: the decoder keeps the first
    tty.line = (tty.line ?? '') + (tty.decoder ??= new TextDecoder()).decode(bytes.subarray(end + 1), { stream: true });
    return length;
};
// at the end of a program: what has no end of line
TTY.stream_ops.fsync = ({ tty }) => {
    if (tty?.line) {
        const { line } = tty;
        tty.line = '';
        (tty.ops === TTY.default_tty1_ops ? err : out)(line);
    }
};
