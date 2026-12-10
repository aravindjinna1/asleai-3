class PcmDownsampleProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = (options && options.processorOptions && options.processorOptions.targetRate) || 16000;
    this.frameSize = (options && options.processorOptions && options.processorOptions.frameSize) || 800; // 50ms at 16kHz
    this._buffer = new Float32Array(this.frameSize);
    this._offset = 0;
    this._sumSq = 0;
    this._peak = 0;
    this._acc = 0;
    this._accWeight = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const ch0 = input[0];
    const chCount = input.length;
    const len = ch0.length;
    const ratio = sampleRate / this.targetRate;

    const readSample = (idx) => {
      if (chCount === 1) return ch0[idx] || 0;
      let sum = 0;
      for (let c = 0; c < chCount; c++) {
        sum += input[c][idx] || 0;
      }
      return sum / chCount;
    };

    const pushDownsampled = (s) => {
      this._buffer[this._offset++] = s;
      this._sumSq += s * s;
      const a = Math.abs(s);
      if (a > this._peak) this._peak = a;
      if (this._offset >= this.frameSize) {
        this._flush();
      }
    };

    if (ratio <= 1.001 && ratio >= 0.999) {
      for (let i = 0; i < len; i++) {
        pushDownsampled(readSample(i));
      }
      return true;
    }

    // Continuous anti-aliased box-filter downsampling across render quanta
    for (let i = 0; i < len; i++) {
      const sample = readSample(i);
      const need = ratio - this._accWeight;
      if (need > 1 + 1e-6) {
        this._acc += sample;
        this._accWeight += 1;
      } else if (Math.abs(need - 1) <= 1e-6) {
        this._acc += sample;
        pushDownsampled(this._acc / ratio);
        this._acc = 0;
        this._accWeight = 0;
      } else {
        this._acc += sample * need;
        pushDownsampled(this._acc / ratio);
        const rem = 1 - need;
        this._acc = sample * rem;
        this._accWeight = rem;
      }
    }

    return true;
  }

  _flush() {
    const out = new Int16Array(this.frameSize);
    for (let i = 0; i < this.frameSize; i++) {
      const clamped = Math.max(-1, Math.min(1, this._buffer[i]));
      out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    const rms = Math.sqrt(this._sumSq / this.frameSize);
    const peak = this._peak;
    this.port.postMessage(
      { type: "pcm", buffer: out.buffer, rms, peak },
      [out.buffer]
    );
    this._offset = 0;
    this._sumSq = 0;
    this._peak = 0;
  }
}

registerProcessor("pcm-downsample-processor", PcmDownsampleProcessor);
