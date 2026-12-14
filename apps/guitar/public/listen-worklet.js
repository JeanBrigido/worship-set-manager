// Audio worklet for the guitar app's listening features. It does no
// processing: it collects the microphone's samples into blocks of `hop` and
// posts each block with the audio-clock frame it ends on, so the page can
// line up what it hears with the click to the sample.
class WsmCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const hop = (options && options.processorOptions && options.processorOptions.hop) || 1024;
    this.hop = hop;
    this.buf = new Float32Array(hop);
    this.n = 0;
  }

  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.hop) {
          this.port.postMessage({ samples: this.buf, endFrame: currentFrame + i + 1 }, [this.buf.buffer]);
          this.buf = new Float32Array(this.hop);
          this.n = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('wsm-capture', WsmCapture);
