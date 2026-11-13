/**
 * The private address people forward newsletters and articles to. Mail from the account's own
 * email is accepted; anything else is dropped.
 */

export type EmailInAddress = {
    address: string;
    allowedSenders: string[];
    /** False until the backend that receives mail exists. */
    receiving: boolean;
};

export interface EmailInService {
    getAddress(): Promise<EmailInAddress>;
    /** A new address, for when the old one gets spam. The old one stops working. */
    rotate(): Promise<EmailInAddress>;
}
