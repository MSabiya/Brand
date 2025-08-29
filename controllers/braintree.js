// Load environment variables from a .env file into process.env
// This line MUST be at the very top of your main server file (e.g., app.js or server.js)
// or at the top of this controller file if it's imported early.
require('dotenv').config(); 

// Import the Braintree Node.js SDK
const braintree = require('braintree'); 

// Initialize the Braintree Gateway
// This is the CRITICAL step for securely connecting to Braintree.
// Credentials MUST be pulled from environment variables (process.env.YOUR_VAR)
// to avoid hardcoding sensitive information directly in your source code.
const gateway = new braintree.BraintreeGateway({
  // 'environment' determines if you're using Sandbox (for testing) or Production (for live transactions).
  // Always use Sandbox for development and testing.
  environment: braintree.Environment.Sandbox, // Change to braintree.Environment.Production for live deployments
  
  // Your Braintree Merchant ID
  merchantId: process.env.BRAINTREE_MERCHANT_ID,
  
  // Your Braintree Public Key
  publicKey: process.env.BRAINTREE_PUBLIC_KEY,
  
  // Your Braintree Private Key
  privateKey: process.env.BRAINTREE_PRIVATE_KEY,
});

/**
 * @desc Generates a Braintree client token for the frontend application.
 * This token authorizes the client-side Braintree SDK (Drop-in UI) to communicate
 * directly with Braintree servers, enabling secure collection of payment information.
 * * @route GET /api/braintree/getToken/:userId
 * @access Private - Requires user authentication to prevent unauthorized token generation.
 * * @param {Object} req - The Express request object.
 * @param {Object} res - The Express response object.
 */
exports.generateToken = (req, res) => {
  // Use the Braintree gateway to generate a client token.
  // The empty object {} means no specific customer ID or options are passed.
  gateway.clientToken.generate({}, function (err, response) {
    if (err) {
      // If there's an error during token generation:
      // 1. Log the detailed error to the server console for debugging.
      console.error("Braintree client token generation failed:", err);
      // 2. Send a 500 Internal Server Error status to the frontend with the error object.
      // This informs the client that something went wrong on the server side.
      return res.status(500).send(err);
    } else {
      // If token generation is successful:
      // 1. Log a success message to the server console.
      console.log("Braintree client token generated successfully.");
      // 2. Send the entire response object (which contains the clientToken string) to the frontend.
      return res.send(response);
    }
  });
};

/**
 * @desc Processes a payment transaction using a payment method nonce and amount
 * received from the client-side Braintree Drop-in UI.
 * Creates a sale transaction with Braintree, authorizing and capturing funds.
 * * @route POST /api/braintree/payment/:userId
 * @access Private - Requires user authentication to prevent unauthorized payment processing.
 * * @param {Object} req - The Express request object.
 * @param {Object} res - The Express response object.
 */
exports.processPayment = (req, res) => {
  // Extract payment method nonce and amount from the request body sent by the frontend.
  const { paymentMethodNonce, amount } = req.body;

  // Basic validation for received payment data.
  // Ensure that both nonce and amount are present and the amount is a positive number.
  if (!paymentMethodNonce || !amount || parseFloat(amount) <= 0) {
    console.error("Invalid payment data received: Nonce or amount missing/invalid. Req body:", req.body);
    // Send a 400 Bad Request status if validation fails.
    return res.status(400).json({ error: "Invalid payment data provided. Please check nonce and amount." });
  }

  // Create a sale transaction with the Braintree gateway.
  gateway.transaction.sale(
    {
      amount: parseFloat(amount), // Ensure the amount is a float
      paymentMethodNonce: paymentMethodNonce,
      options: {
        submitForSettlement: true, // This option automatically captures and settles the funds
      },
      // You can add more options here, e.g., orderId, customer details, billing address, etc.
      // orderId: req.body.orderId,
      // customer: {
      //   id: req.params.userId,
      //   firstName: req.profile.name, // Assuming you have user details from middleware
      // },
      // billing: {
      //   postalCode: '12345'
      // }
    },
    (error, result) => {
      if (error) {
        // If there's an error during transaction processing:
        // 1. Log the detailed error from Braintree for debugging.
        console.error("Braintree transaction sale failed:", error);
        // 2. Send a 500 Internal Server Error status to the frontend with the error object.
        return res.status(500).json({ error: error.message || "Payment transaction failed." });
      } else if (result.success) {
        // If the transaction is successful:
        // 1. Log success message and transaction ID.
        console.log("Braintree transaction processed successfully. Transaction ID:", result.transaction.id);
        // 2. Send the full transaction result object to the frontend.
        return res.json(result);
      } else {
        // If transaction was not successful (e.g., declined due to invalid card details)
        // Braintree provides detailed errors in result.errors
        console.error("Braintree transaction failed with errors:", result.errors.deepErrors());
        // Extract a user-friendly error message.
        const firstError = result.errors.deepErrors().length > 0
          ? result.errors.deepErrors()[0].message
          : "Payment failed due to an unknown issue.";
        return res.status(400).json({ error: firstError });
      }
    }
  );
};
