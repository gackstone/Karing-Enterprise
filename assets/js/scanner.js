(function (window) {
    'use strict';

    const TARGET_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'codabar', 'qr_code'];
    const DECODE_INTERVAL_MS = 110; // ~9 decodes per second
    const DEFAULT_DEDUPE_MS = 1500;
    const VENDOR_SCRIPT_SRC = '/assets/vendor/barcode-detector/zxing.min.js';

    let overlayEl = null;
    let videoEl = null;
    let stageEl = null;
    let msgEl = null;
    let countEl = null;
    let torchBtn = null;
    let manualInputEl = null;
    let canvasEl = null;
    let canvasCtx = null;

    let activeStream = null;
    let activeTrack = null;
    let decodeTimer = null;
    let isScanning = false;
    let isDecodingFrame = false;
    let torchOn = false;
    let scanCount = 0;
    let currentOptions = { mode: 'single', onDetect: null, onClose: null };
    let lastCode = '';
    let lastCodeTime = 0;

    let nativeDetector = null;
    let zxingReader = null;
    let vendorLoadPromise = null;
    let audioCtx = null;

    function getScannerSettings() {
        if (window.KaringApi && typeof window.KaringApi.getStoredSettings === 'function') {
            return window.KaringApi.getStoredSettings() || {};
        }
        return {};
    }

    function normalizeScannedCode(raw) {
        return String(raw || '')
            .replace(/[\x00-\x1F\x7F]/g, '')
            .replace(/^\][A-Za-z][0-9]/, '')
            .trim();
    }

    function escapeHtml(val) {
        if (window.KaringLayout && typeof window.KaringLayout.escapeHtml === 'function') {
            return window.KaringLayout.escapeHtml(val);
        }
        return String(val || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function expandUpcEToUpcA(upce) {
        const digits = String(upce || '').replace(/\D/g, '');
        let numSys = '0';
        let body = '';
        let check = '';

        if (digits.length === 8) {
            numSys = digits[0];
            body = digits.slice(1, 7);
            check = digits[7];
        } else if (digits.length === 7) {
            numSys = digits[0];
            body = digits.slice(1, 7);
        } else if (digits.length === 6) {
            body = digits;
        } else {
            return null;
        }

        const d1 = body[0];
        const d2 = body[1];
        const d3 = body[2];
        const d4 = body[3];
        const d5 = body[4];
        const d6 = body[5];
        let expanded = '';

        if (d6 === '0' || d6 === '1' || d6 === '2') {
            expanded = `${numSys}${d1}${d2}${d6}0000${d3}${d4}${d5}`;
        } else if (d6 === '3') {
            expanded = `${numSys}${d1}${d2}${d3}00000${d4}${d5}`;
        } else if (d6 === '4') {
            expanded = `${numSys}${d1}${d2}${d3}${d4}00000${d5}`;
        } else {
            expanded = `${numSys}${d1}${d2}${d3}${d4}${d5}0000${d6}`;
        }

        return check ? `${expanded}${check}` : expanded;
    }

    function verifyGs1Mod10(digits) {
        if (!/^\d+$/.test(digits) || digits.length < 8) return false;
        const len = digits.length;
        const expectedCheck = Number(digits[len - 1]);
        let sum = 0;

        for (let i = 0; i < len - 1; i++) {
            const d = Number(digits[len - 2 - i]);
            const weight = (i % 2 === 0) ? 3 : 1;
            sum += d * weight;
        }

        const calcCheck = (10 - (sum % 10)) % 10;
        return calcCheck === expectedCheck;
    }

    function isValidBarcode(rawValue, format) {
        const code = normalizeScannedCode(rawValue);
        if (!code) return false;

        const fmt = String(format || '').toLowerCase();

        if (fmt === 'ean_13' || (fmt === '' && /^\d{13}$/.test(code))) {
            return /^\d{13}$/.test(code) && verifyGs1Mod10(code);
        }
        if (fmt === 'ean_8' || (fmt === '' && /^\d{8}$/.test(code))) {
            return /^\d{8}$/.test(code) && verifyGs1Mod10(code);
        }
        if (fmt === 'upc_a' || (fmt === '' && /^\d{12}$/.test(code))) {
            return /^\d{12}$/.test(code) && verifyGs1Mod10(code);
        }
        if (fmt === 'upc_e') {
            if (!/^\d{6,8}$/.test(code)) return false;
            if (code.length === 8) {
                const upca = expandUpcEToUpcA(code);
                return Boolean(upca && verifyGs1Mod10(upca));
            }
            return true;
        }

        return true;
    }

    function playBeep() {
        const cfg = getScannerSettings();
        if (cfg.scan_beep === false) return;
        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) return;
            if (!audioCtx) {
                audioCtx = new AudioContextClass();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => {});
            }
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1046.5, audioCtx.currentTime);
            gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.09);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.09);
        } catch (e) {}
    }

    function triggerFeedback() {
        playBeep();
        try {
            if (navigator.vibrate) {
                navigator.vibrate(60);
            }
        } catch (e) {}

        if (stageEl) {
            stageEl.classList.add('scan-flash');
            setTimeout(() => {
                if (stageEl) stageEl.classList.remove('scan-flash');
            }, 260);
        }
    }

    function ensureOverlayDom() {
        if (overlayEl) return;

        overlayEl = document.createElement('div');
        overlayEl.id = 'karingScannerOverlay';
        overlayEl.className = 'karing-scanner-overlay d-none';
        overlayEl.setAttribute('role', 'dialog');
        overlayEl.setAttribute('aria-modal', 'true');
        overlayEl.setAttribute('aria-label', 'Barcode Scanner');

        overlayEl.innerHTML = `
            <div class="karing-scanner-header">
                <div class="d-flex align-items-center gap-2">
                    <h2 class="karing-scanner-title"><i class="bi bi-upc-scan"></i> Scan Barcode</h2>
                    <span id="karingScannerCount" class="karing-scanner-count d-none">0 scanned</span>
                </div>
                <div class="karing-scanner-actions">
                    <button id="karingScannerTorchBtn" type="button" class="karing-scanner-btn d-none" aria-label="Toggle camera flash" aria-pressed="false">
                        <i class="bi bi-lightning-fill" aria-hidden="true"></i> Torch
                    </button>
                    <button id="karingScannerCloseBtn" type="button" class="karing-scanner-btn" aria-label="Close barcode scanner">
                        <i class="bi bi-x-lg" aria-hidden="true"></i> Close
                    </button>
                </div>
            </div>

            <div id="karingScannerStage" class="karing-scanner-stage">
                <video id="karingScannerVideo" class="karing-scanner-video" playsinline muted autoplay></video>
                <div class="karing-scanner-viewfinder" aria-hidden="true"></div>
                <div id="karingScannerMessage" class="karing-scanner-message" role="status" aria-live="polite">
                    Align barcode within the frame...
                </div>
            </div>

            <div class="karing-scanner-footer">
                <form id="karingScannerManualForm" class="karing-scanner-manual-form">
                    <label for="karingScannerManualInput" class="visually-hidden">Enter barcode manually</label>
                    <input id="karingScannerManualInput" type="text" class="form-control" placeholder="Or type barcode manually and press Add..." autocomplete="off">
                    <button type="submit" class="btn btn-ke-primary">Use Code</button>
                </form>
            </div>
        `;

        document.body.appendChild(overlayEl);

        videoEl = document.getElementById('karingScannerVideo');
        stageEl = document.getElementById('karingScannerStage');
        msgEl = document.getElementById('karingScannerMessage');
        countEl = document.getElementById('karingScannerCount');
        torchBtn = document.getElementById('karingScannerTorchBtn');
        manualInputEl = document.getElementById('karingScannerManualInput');

        canvasEl = document.createElement('canvas');
        canvasCtx = canvasEl.getContext('2d', { willReadFrequently: true });

        document.getElementById('karingScannerCloseBtn').addEventListener('click', () => {
            closeScanner();
        });

        torchBtn.addEventListener('click', toggleTorch);

        document.getElementById('karingScannerManualForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const val = String(manualInputEl.value || '').trim();
            if (!val) return;
            manualInputEl.value = '';
            handleDetectedCode(val, 'manual', true);
        });
    }

    function setScannerMessage(text, isError = false) {
        if (!msgEl) return;
        msgEl.textContent = text;
        msgEl.classList.toggle('is-error', Boolean(isError));
    }

    async function loadVendorFallback() {
        if (window.ZXing) return window.ZXing;
        if (vendorLoadPromise) return vendorLoadPromise;

        vendorLoadPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = VENDOR_SCRIPT_SRC;
            script.async = true;
            script.onload = () => {
                if (window.ZXing) {
                    resolve(window.ZXing);
                } else {
                    reject(new Error('Barcode fallback library failed to initialize.'));
                }
            };
            script.onerror = () => {
                vendorLoadPromise = null;
                reject(new Error('Unable to load local barcode decoder library.'));
            };
            document.head.appendChild(script);
        });

        return vendorLoadPromise;
    }

    async function initDecoder() {
        if (nativeDetector || zxingReader) return true;

        if ('BarcodeDetector' in window && typeof window.BarcodeDetector.getSupportedFormats === 'function') {
            try {
                const supported = await window.BarcodeDetector.getSupportedFormats();
                if (Array.isArray(supported) && supported.length > 0) {
                    const wanted = TARGET_FORMATS.filter((f) => supported.includes(f));
                    if (wanted.length > 0) {
                        nativeDetector = new window.BarcodeDetector({ formats: wanted });
                        return true;
                    }
                }
            } catch (e) {}
        }

        const ZXing = await loadVendorFallback();
        const hints = new Map();
        if (ZXing.DecodeHintType && ZXing.BarcodeFormat) {
            const formats = [
                ZXing.BarcodeFormat.EAN_13,
                ZXing.BarcodeFormat.EAN_8,
                ZXing.BarcodeFormat.UPC_A,
                ZXing.BarcodeFormat.UPC_E,
                ZXing.BarcodeFormat.CODE_128,
                ZXing.BarcodeFormat.CODE_39,
                ZXing.BarcodeFormat.ITF,
                ZXing.BarcodeFormat.CODABAR,
                ZXing.BarcodeFormat.QR_CODE
            ].filter((f) => f !== undefined);
            hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, formats);
        }
        zxingReader = new ZXing.MultiFormatReader();
        zxingReader.setHints(hints);
        return true;
    }

    function mapZxingFormat(zxingFmt) {
        if (!window.ZXing || !window.ZXing.BarcodeFormat) return '';
        const BF = window.ZXing.BarcodeFormat;
        if (zxingFmt === BF.EAN_13) return 'ean_13';
        if (zxingFmt === BF.EAN_8) return 'ean_8';
        if (zxingFmt === BF.UPC_A) return 'upc_a';
        if (zxingFmt === BF.UPC_E) return 'upc_e';
        if (zxingFmt === BF.CODE_128) return 'code_128';
        if (zxingFmt === BF.CODE_39) return 'code_39';
        if (zxingFmt === BF.ITF) return 'itf';
        if (zxingFmt === BF.CODABAR) return 'codabar';
        if (zxingFmt === BF.QR_CODE) return 'qr_code';
        return '';
    }

    async function decodeSingleFrame() {
        if (!isScanning || isDecodingFrame || !videoEl || videoEl.readyState < 2) return;
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        if (!vw || !vh) return;

        isDecodingFrame = true;
        try {
            if (nativeDetector) {
                const results = await nativeDetector.detect(videoEl);
                if (results && results.length > 0) {
                    for (const res of results) {
                        const raw = normalizeScannedCode(res.rawValue);
                        const fmt = String(res.format || '').toLowerCase();
                        if (raw && isValidBarcode(raw, fmt)) {
                            handleDetectedCode(raw, fmt, false);
                            break;
                        }
                    }
                }
            } else if (zxingReader && window.ZXing) {
                canvasEl.width = vw;
                canvasEl.height = vh;
                canvasCtx.drawImage(videoEl, 0, 0, vw, vh);
                const imageData = canvasCtx.getImageData(0, 0, vw, vh);
                const source = new window.ZXing.RGBLuminanceSource(imageData.data, vw, vh);
                const bitmap = new window.ZXing.BinaryBitmap(new window.ZXing.HybridBinarizer(source));
                try {
                    const result = zxingReader.decode(bitmap);
                    if (result && result.getText) {
                        const raw = normalizeScannedCode(result.getText());
                        const fmt = mapZxingFormat(result.getBarcodeFormat ? result.getBarcodeFormat() : null);
                        if (raw && isValidBarcode(raw, fmt)) {
                            handleDetectedCode(raw, fmt, false);
                        }
                    }
                } catch (decodeErr) {
                    // NotFoundException on normal empty frames is expected
                }
            }
        } catch (err) {
            // Ignore transient frame decode errors
        } finally {
            isDecodingFrame = false;
        }
    }

    function handleDetectedCode(code, format, isManual) {
        const cleanCode = normalizeScannedCode(code);
        if (!cleanCode) return;

        const cfg = getScannerSettings();
        const dedupeMs = Math.min(Math.max(Number(cfg.scan_dedupe_ms) || DEFAULT_DEDUPE_MS, 200), 10000);

        const now = Date.now();
        if (!isManual && cleanCode === lastCode && (now - lastCodeTime) < dedupeMs) {
            return;
        }

        lastCode = cleanCode;
        lastCodeTime = now;
        scanCount += 1;

        triggerFeedback();

        if (currentOptions.mode === 'continuous' && countEl) {
            countEl.textContent = `${scanCount} scanned`;
            countEl.classList.remove('d-none');
        }

        setScannerMessage(`Scanned: ${escapeHtml(cleanCode)}`, false);

        if (typeof currentOptions.onDetect === 'function') {
            try {
                currentOptions.onDetect(cleanCode);
            } catch (e) {}
        }

        if (currentOptions.mode !== 'continuous') {
            closeScanner();
        }
    }

    async function toggleTorch() {
        if (!activeTrack) return;
        try {
            torchOn = !torchOn;
            await activeTrack.applyConstraints({
                advanced: [{ torch: torchOn }]
            });
            if (torchBtn) {
                torchBtn.classList.toggle('torch-active', torchOn);
                torchBtn.setAttribute('aria-pressed', torchOn ? 'true' : 'false');
            }
        } catch (e) {
            torchOn = false;
        }
    }

    function stopCameraTracks() {
        if (decodeTimer) {
            clearInterval(decodeTimer);
            decodeTimer = null;
        }
        isDecodingFrame = false;
        torchOn = false;

        if (activeStream) {
            try {
                activeStream.getTracks().forEach((track) => {
                    try {
                        track.stop();
                    } catch (e) {}
                });
            } catch (e) {}
            activeStream = null;
        }
        activeTrack = null;

        if (videoEl) {
            try {
                videoEl.pause();
                videoEl.srcObject = null;
            } catch (e) {}
        }

        if (torchBtn) {
            torchBtn.classList.add('d-none');
            torchBtn.classList.remove('torch-active');
            torchBtn.setAttribute('aria-pressed', 'false');
        }
    }

    async function openScanner(options = {}) {
        ensureOverlayDom();
        stopCameraTracks();

        currentOptions = {
            mode: options.mode === 'continuous' ? 'continuous' : 'single',
            onDetect: typeof options.onDetect === 'function' ? options.onDetect : null,
            onClose: typeof options.onClose === 'function' ? options.onClose : null
        };

        scanCount = 0;
        lastCode = '';
        lastCodeTime = 0;
        isScanning = true;

        if (countEl) {
            if (currentOptions.mode === 'continuous') {
                countEl.textContent = '0 scanned';
                countEl.classList.remove('d-none');
            } else {
                countEl.classList.add('d-none');
            }
        }

        overlayEl.classList.remove('d-none');
        setScannerMessage('Starting camera...', false);

        if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
            setScannerMessage('Camera access requires HTTPS or localhost. Please enter the barcode manually below.', true);
            if (manualInputEl) manualInputEl.focus();
            return;
        }

        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
            setScannerMessage('Camera scanning is not supported in this browser. Please enter the barcode manually below.', true);
            if (manualInputEl) manualInputEl.focus();
            return;
        }

        try {
            await initDecoder();
        } catch (decoderErr) {
            setScannerMessage('Barcode decoder unavailable. Please enter the barcode manually below.', true);
            if (manualInputEl) manualInputEl.focus();
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { ideal: 'environment' },
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                },
                audio: false
            });

            if (!isScanning) {
                stream.getTracks().forEach((t) => t.stop());
                return;
            }

            activeStream = stream;
            const tracks = stream.getVideoTracks();
            activeTrack = tracks && tracks.length > 0 ? tracks[0] : null;

            videoEl.srcObject = stream;
            await videoEl.play().catch(() => {});

            if (activeTrack && typeof activeTrack.getCapabilities === 'function') {
                try {
                    const caps = activeTrack.getCapabilities();
                    if (caps && caps.torch) {
                        torchBtn.classList.remove('d-none');
                    }
                } catch (e) {}
            }

            setScannerMessage('Align barcode within the frame...', false);
            decodeTimer = setInterval(decodeSingleFrame, DECODE_INTERVAL_MS);
        } catch (err) {
            const errName = String((err && err.name) || '');
            if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
                setScannerMessage('Camera permission was denied. Allow camera access in browser settings or enter the code manually.', true);
            } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
                setScannerMessage('No camera was found on this device. Please enter the barcode manually below.', true);
            } else {
                setScannerMessage('Could not start camera. Please enter the barcode manually below.', true);
            }
            if (manualInputEl) manualInputEl.focus();
        }
    }

    function closeScanner() {
        const wasScanning = isScanning;
        isScanning = false;
        stopCameraTracks();

        if (overlayEl) {
            overlayEl.classList.add('d-none');
        }

        if (wasScanning && currentOptions && typeof currentOptions.onClose === 'function') {
            const cb = currentOptions.onClose;
            currentOptions.onClose = null;
            try {
                cb();
            } catch (e) {}
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && isScanning) {
            closeScanner();
        }
    });

    window.addEventListener('pagehide', () => {
        if (isScanning) {
            closeScanner();
        }
    });

    window.KaringScanner = {
        open: openScanner,
        close: closeScanner,
        isOpen: () => isScanning,
        playBeep: playBeep,
        normalizeCode: normalizeScannedCode
    };
})(window);
