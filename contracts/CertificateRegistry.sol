// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IInstitutionRegistry {
    function isAuthorizedInstitution(address institution) external view returns (bool);
}

contract CertificateRegistry {
    struct Certificate {
        bytes32 documentHash;
        address issuer;
        address issuedTo;
        uint256 issuedAt;
        bool revoked;
        string ipfsCid;
    }

    enum VerificationStatus {
        NotFound,
        Valid,
        HashMismatch,
        Revoked
    }

    IInstitutionRegistry public immutable institutionRegistry;
    mapping(bytes32 => Certificate) private certificates;

    event CertificateIssued(
        bytes32 indexed certificateId,
        address indexed issuer,
        address indexed issuedTo,
        bytes32 documentHash,
        uint256 issuedAt,
        string ipfsCid
    );
    event CertificateRevoked(bytes32 indexed certificateId, address indexed issuer);

    error ZeroAddress();
    error UnauthorizedInstitution(address caller);
    error InvalidCertificateId();
    error InvalidDocumentHash();
    error CertificateAlreadyExists(bytes32 certificateId);
    error CertificateNotFound(bytes32 certificateId);
    error NotOriginalIssuer(address caller, address issuer);
    error CertificateAlreadyRevoked(bytes32 certificateId);

    constructor(address institutionRegistryAddress) {
        if (institutionRegistryAddress == address(0)) revert ZeroAddress();
        institutionRegistry = IInstitutionRegistry(institutionRegistryAddress);
    }

    function issueCertificate(bytes32 certificateId, bytes32 documentHash) external {
        _issueCertificate(certificateId, documentHash, address(0), "");
    }

    function issueCertificateWithIpfs(
        bytes32 certificateId,
        bytes32 documentHash,
        string calldata ipfsCid
    ) external {
        _issueCertificate(certificateId, documentHash, address(0), ipfsCid);
    }

    function issueCertificateFor(
        bytes32 certificateId,
        bytes32 documentHash,
        address issuedTo,
        string calldata ipfsCid
    ) external {
        if (issuedTo == address(0)) revert ZeroAddress();
        _issueCertificate(certificateId, documentHash, issuedTo, ipfsCid);
    }

    function _issueCertificate(
        bytes32 certificateId,
        bytes32 documentHash,
        address issuedTo,
        string memory ipfsCid
    ) internal {
        if (!institutionRegistry.isAuthorizedInstitution(msg.sender)) {
            revert UnauthorizedInstitution(msg.sender);
        }
        if (certificateId == bytes32(0)) revert InvalidCertificateId();
        if (documentHash == bytes32(0)) revert InvalidDocumentHash();
        if (certificates[certificateId].issuedAt != 0) {
            revert CertificateAlreadyExists(certificateId);
        }

        uint256 timestamp = block.timestamp;
        certificates[certificateId] = Certificate({
            documentHash: documentHash,
            issuer: msg.sender,
            issuedTo: issuedTo,
            issuedAt: timestamp,
            revoked: false,
            ipfsCid: ipfsCid
        });

        emit CertificateIssued(certificateId, msg.sender, issuedTo, documentHash, timestamp, ipfsCid);
    }

    function revokeCertificate(bytes32 certificateId) external {
        Certificate storage cert = certificates[certificateId];
        if (cert.issuedAt == 0) revert CertificateNotFound(certificateId);
        if (cert.issuer != msg.sender) revert NotOriginalIssuer(msg.sender, cert.issuer);
        if (cert.revoked) revert CertificateAlreadyRevoked(certificateId);

        cert.revoked = true;
        emit CertificateRevoked(certificateId, msg.sender);
    }

    function getCertificate(bytes32 certificateId)
        external
        view
        returns (
            bytes32 documentHash,
            address issuer,
            address issuedTo,
            uint256 issuedAt,
            bool revoked,
            bool exists,
            string memory ipfsCid
        )
    {
        Certificate storage cert = certificates[certificateId];
        exists = cert.issuedAt != 0;
        return (
            cert.documentHash,
            cert.issuer,
            cert.issuedTo,
            cert.issuedAt,
            cert.revoked,
            exists,
            cert.ipfsCid
        );
    }

    function verifyCertificate(bytes32 certificateId, bytes32 suppliedHash) external view returns (bool) {
        Certificate storage cert = certificates[certificateId];
        if (cert.issuedAt == 0 || cert.revoked || suppliedHash == bytes32(0)) {
            return false;
        }
        return cert.documentHash == suppliedHash;
    }

    function getVerificationStatus(bytes32 certificateId, bytes32 suppliedHash)
        external
        view
        returns (
            VerificationStatus status,
            address issuer,
            uint256 issuedAt
        )
    {
        Certificate storage cert = certificates[certificateId];
        if (cert.issuedAt == 0) {
            return (VerificationStatus.NotFound, address(0), 0);
        }
        if (cert.revoked) {
            return (VerificationStatus.Revoked, cert.issuer, cert.issuedAt);
        }
        if (suppliedHash == bytes32(0) || cert.documentHash != suppliedHash) {
            return (VerificationStatus.HashMismatch, cert.issuer, cert.issuedAt);
        }
        return (VerificationStatus.Valid, cert.issuer, cert.issuedAt);
    }
}
