// Client-side IPFS upload (Pinata JWT or local IPFS node) and gateway download helpers
(function (global) {
  const SETTINGS_KEY = "certichain_ipfs_settings_v1";
  const FALLBACK_GATEWAYS = [
    "https://ipfs.io/ipfs/",
    "https://dweb.link/ipfs/",
    "https://gateway.pinata.cloud/ipfs/",
  ];

  function loadSettings() {
    try {
      const raw = global.localStorage.getItem(SETTINGS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        mode: parsed.mode || "pinata",
        pinataJwt: parsed.pinataJwt || "",
        apiUrl: parsed.apiUrl || "http://127.0.0.1:5001",
        gatewayBase: parsed.gatewayBase || "https://ipfs.io/ipfs/",
      };
    } catch (_) {
      return {
        mode: "pinata",
        pinataJwt: "",
        apiUrl: "http://127.0.0.1:5001",
        gatewayBase: "https://ipfs.io/ipfs/",
      };
    }
  }

  function saveSettings(next) {
    const current = loadSettings();
    const merged = { ...current, ...next };
    global.localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    return merged;
  }

  function cleanCid(rawCid) {
    return String(rawCid || "")
      .trim()
      .replace(/^ipfs:\/\//i, "")
      .replace(/^\/ipfs\//i, "");
  }

  function normalizeGatewayBase(base) {
    const trimmed = String(base || "https://ipfs.io/ipfs/").trim();
    return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  }

  function getGatewayUrl(cid, gatewayBase) {
    const cleaned = cleanCid(cid);
    if (!cleaned) return "";
    return `${normalizeGatewayBase(gatewayBase || loadSettings().gatewayBase)}${cleaned}`;
  }

  async function uploadFileToIpfs(file, options = {}) {
    if (!file) {
      throw new Error("Select a certificate file before uploading to IPFS.");
    }
    const settings = { ...loadSettings(), ...options };
    const formData = new FormData();
    formData.append("file", file, file.name);

    if (settings.mode === "local") {
      const base = String(settings.apiUrl || "http://127.0.0.1:5001").replace(/\/+$/, "");
      const res = await fetch(`${base}/api/v0/add`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        throw new Error(`Local IPFS node error (${res.status}): ${await res.text()}`);
      }
      const data = await res.json();
      if (!data.Hash) {
        throw new Error("Local IPFS node response did not include a CID.");
      }
      return {
        cid: data.Hash,
        gatewayUrl: getGatewayUrl(data.Hash, settings.gatewayBase),
      };
    }

    const jwt = String(settings.pinataJwt || "").trim();
    if (!jwt) {
      throw new Error("Enter your Pinata JWT in IPFS settings, switch to Local IPFS node, or paste an existing CID.");
    }

    const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
      body: formData,
    });

    if (!res.ok) {
      let detail = "";
      try {
        const errJson = await res.json();
        detail = errJson.error?.details || errJson.error?.reason || errJson.message || "";
      } catch (_) {
        detail = await res.text();
      }
      throw new Error(`Pinata upload failed (${res.status})${detail ? `: ${detail}` : ""}`);
    }

    const data = await res.json();
    if (!data.IpfsHash) {
      throw new Error("Pinata response did not include IpfsHash.");
    }

    return {
      cid: data.IpfsHash,
      gatewayUrl: getGatewayUrl(data.IpfsHash, settings.gatewayBase),
    };
  }

  async function fetchFromIpfs(cid) {
    const cleaned = cleanCid(cid);
    if (!cleaned) {
      throw new Error("No IPFS CID is attached to this certificate.");
    }

    const preferred = normalizeGatewayBase(loadSettings().gatewayBase);
    const gateways = [preferred, ...FALLBACK_GATEWAYS.filter((g) => g !== preferred)];
    let lastError = null;

    for (const base of gateways) {
      const url = `${base}${cleaned}`;
      try {
        const res = await fetch(url);
        if (!res.ok) {
          lastError = new Error(`Gateway ${base} returned HTTP ${res.status}`);
          continue;
        }
        const blob = await res.blob();
        const bytes = await blob.arrayBuffer();
        return {
          cid: cleaned,
          url,
          blob,
          bytes,
          contentType: res.headers.get("content-type") || blob.type || "application/octet-stream",
        };
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error("Could not download certificate from IPFS gateways.");
  }

  function inferExtension(contentType) {
    const type = String(contentType || "").toLowerCase();
    if (type.includes("pdf")) return ".pdf";
    if (type.includes("png")) return ".png";
    if (type.includes("jpeg") || type.includes("jpg")) return ".jpg";
    if (type.includes("svg")) return ".svg";
    if (type.includes("json")) return ".json";
    if (type.includes("text/plain")) return ".txt";
    return "";
  }

  async function downloadFromIpfs(cid, baseName) {
    const result = await fetchFromIpfs(cid);
    const ext = inferExtension(result.contentType);
    const safeBase = String(baseName || `certificate-${cleanCid(cid).slice(0, 10)}`).replace(
      /[^a-zA-Z0-9._-]/g,
      "_",
    );
    const filename = safeBase.includes(".") ? safeBase : `${safeBase}${ext}`;

    const objectUrl = URL.createObjectURL(result.blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

    return { filename, url: result.url, contentType: result.contentType };
  }

  async function sha256Bytes(bytes) {
    if (!global.crypto || !global.crypto.subtle) {
      throw new Error("Web Crypto API is not available. Open over localhost or HTTPS.");
    }
    const digest = await global.crypto.subtle.digest("SHA-256", bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    return "0x" + hex;
  }

  global.CertiChainIpfs = {
    loadSettings,
    saveSettings,
    cleanCid,
    getGatewayUrl,
    uploadFileToIpfs,
    fetchFromIpfs,
    downloadFromIpfs,
    sha256Bytes,
  };
})(window);
