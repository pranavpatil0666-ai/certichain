// Calculate SHA-256 hash of a File in the browser using Web Crypto API
async function sha256File(file) {
  if (!file) {
    throw new Error("Please select a certificate file.");
  }
  if (file.size === 0) {
    throw new Error("The selected file is empty.");
  }
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error("Web Crypto API is not available. Open over localhost or HTTPS.");
  }

  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return "0x" + hex;
}

window.CertiChainHashing = { sha256File };
