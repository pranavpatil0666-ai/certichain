(function () {
  const { CertiChainConfig, CertiChainWallet, CertiChainHashing } = window;

  const RESULT_COPY = {
    VALID: {
      title: "Valid",
      badgeClass: "badge-success",
      panelClass: "result-valid",
      description:
        "The uploaded file matches the SHA-256 hash registered on-chain and the certificate is active.",
    },
    HASH_MISMATCH: {
      title: "Hash Mismatch",
      badgeClass: "badge-warning",
      panelClass: "result-mismatch",
      description:
        "A record exists for this ID, but the uploaded file produces a different SHA-256 hash.",
    },
    REVOKED: {
      title: "Revoked",
      badgeClass: "badge-danger",
      panelClass: "result-revoked",
      description: "This certificate has been revoked by the issuing institution.",
    },
    NOT_FOUND: {
      title: "Not Found",
      badgeClass: "badge-neutral",
      panelClass: "result-not-found",
      description: "No certificate record exists for this ID.",
    },
  };

  function initVerifyPage() {
    const form = document.getElementById("verify-form");
    if (!form) return;

    const idInput = document.getElementById("verify-cert-id");
    const fileInput = document.getElementById("verify-file-input");
    const fileHashPreview = document.getElementById("verify-file-hash");
    const submitBtn = document.getElementById("verify-submit-btn");
    const errorEl = document.getElementById("verify-error-banner");
    const resultCard = document.getElementById("verify-result-card");
    const resultTitle = document.getElementById("verify-result-title");
    const resultBadge = document.getElementById("verify-result-badge");
    const resultDesc = document.getElementById("verify-result-desc");
    const metaIssuer = document.getElementById("verify-meta-issuer");
    const metaIssuedAt = document.getElementById("verify-meta-issued-at");
    const metaOnChainHash = document.getElementById("verify-meta-onchain-hash");
    const metaSuppliedHash = document.getElementById("verify-meta-supplied-hash");

    // Pre-fill ID when opened from a verification QR link (?id=...)
    const params = new URLSearchParams(window.location.search);
    const presetId = params.get("id");
    if (presetId && idInput) {
      idInput.value = presetId;
    }

    let computedFileHash = "";

    fileInput?.addEventListener("change", async () => {
      computedFileHash = "";
      const file = fileInput.files?.[0];
      if (!file) {
        fileHashPreview.textContent = "Select a file to compute SHA-256";
        return;
      }
      try {
        fileHashPreview.textContent = "Hashing file...";
        computedFileHash = await CertiChainHashing.sha256File(file);
        fileHashPreview.textContent = computedFileHash;
      } catch (err) {
        fileHashPreview.textContent = err.message;
      }
    });

    function showError(msg) {
      errorEl.hidden = !msg;
      errorEl.textContent = msg || "";
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      showError("");
      resultCard.hidden = true;

      try {
        const certificateId = CertiChainConfig.normalizeCertificateId(idInput.value);
        const file = fileInput.files?.[0];
        const suppliedHash = computedFileHash || (await CertiChainHashing.sha256File(file));

        submitBtn.disabled = true;
        submitBtn.textContent = "Checking...";

        const { certificateRegistry } = await CertiChainWallet.getContracts({ readOnly: true });
        const [verification, record] = await Promise.all([
          certificateRegistry.getVerificationStatus(certificateId, suppliedHash),
          certificateRegistry.getCertificate(certificateId),
        ]);

        const statusCode = Number(verification.status);
        const outcomeKey = CertiChainConfig.VERIFICATION_STATUS[statusCode] || "NOT_FOUND";
        const copy = RESULT_COPY[outcomeKey];

        resultCard.hidden = false;
        resultCard.className = `card result-card ${copy.panelClass}`;
        resultTitle.textContent = copy.title;
        resultBadge.textContent = outcomeKey.replace("_", " ");
        resultBadge.className = `badge ${copy.badgeClass}`;
        resultDesc.textContent = copy.description;

        metaIssuer.textContent = record.exists ? record.issuer : "-";
        metaIssuedAt.textContent = record.exists
          ? CertiChainConfig.formatTimestamp(record.issuedAt)
          : "-";
        metaOnChainHash.textContent = record.exists ? record.documentHash : "-";
        metaSuppliedHash.textContent = suppliedHash;
      } catch (err) {
        showError(CertiChainWallet.extractErrorMessage(err));
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Verify Certificate";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initVerifyPage);
})();
