// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract InstitutionRegistry {
    address public admin;
    mapping(address => bool) private isInstitution;

    event InstitutionAuthorized(address indexed institution);
    event InstitutionDisabled(address indexed institution);

    error NotAdmin();
    error ZeroAddress();
    error InstitutionAlreadyAuthorized(address institution);
    error InstitutionNotAuthorized(address institution);

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    function authorizeInstitution(address institution) external onlyAdmin {
        if (institution == address(0)) revert ZeroAddress();
        if (isInstitution[institution]) revert InstitutionAlreadyAuthorized(institution);

        isInstitution[institution] = true;
        emit InstitutionAuthorized(institution);
    }

    function disableInstitution(address institution) external onlyAdmin {
        if (institution == address(0)) revert ZeroAddress();
        if (!isInstitution[institution]) revert InstitutionNotAuthorized(institution);

        isInstitution[institution] = false;
        emit InstitutionDisabled(institution);
    }

    function isAuthorizedInstitution(address institution) external view returns (bool) {
        return isInstitution[institution];
    }
}
