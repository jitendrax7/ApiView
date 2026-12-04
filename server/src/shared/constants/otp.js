export const OTP_PURPOSES = Object.freeze({
    ACCOUNT_VERIFY: "accountverify",
});

export const VALID_OTP_PURPOSES = Object.freeze(Object.values(OTP_PURPOSES));

export const isValidOtpPurpose = (purpose) => VALID_OTP_PURPOSES.includes(purpose);
