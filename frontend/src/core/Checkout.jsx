import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Alert,
  CircularProgress,
  TextField,
  Stack,
} from '@mui/material';
import {
  getBraintreeClientToken,
  processPayment,
  createOrder,
} from './apiCore'; // API calls to your backend
import { emptyCart } from './cartHelpers'; // Utility to clear the cart
import { isAuthenticated } from '../auth'; // Authentication context
import { Link } from 'react-router-dom'; // For navigation
import DropIn from 'braintree-web-drop-in-react'; // Braintree Drop-in UI

const Checkout = ({ products, setRun = (f) => f, run = undefined }) => {
  // State to manage the checkout process
  const [data, setData] = useState({
    loading: false,        // True when an async operation is in progress
    success: false,        // True if the payment and order are successful
    clientToken: null,     // Braintree client token received from the backend
    error: '',             // Stores any error messages from the process
    instance: null,        // The Braintree Drop-in UI instance
    address: '',           // Delivery address provided by the user
  });

  // Get user authentication details
  const { user, token } = isAuthenticated();

  // Function to fetch the Braintree client token from the backend
  const getToken = (userId, authToken) => {
    // Set loading to true while fetching the token
    setData((prev) => ({ ...prev, loading: true }));
    getBraintreeClientToken(userId, authToken)
      .then((res) => {
        if (res.error) {
          // If there's an error, update state with error and set loading to false
          setData((prev) => ({ ...prev, error: res.error, loading: false }));
          console.error("Error fetching client token:", res.error);
        } else {
          // If successful, update state with the client token and set loading to false
          setData((prev) => ({ ...prev, clientToken: res.clientToken, loading: false }));
          console.log("Client token received successfully."); // Log success
        }
      })
      .catch((err) => {
        // Catch network errors during token fetching
        setData((prev) => ({ ...prev, error: 'Failed to get client token from server. Check network or backend logs.', loading: false }));
        console.error("Network or unexpected error fetching client token:", err);
      });
  };

  // useEffect hook to fetch the client token when the component mounts or user/token changes
  useEffect(() => {
    if (user && token) {
      getToken(user._id, token);
    } else {
      console.log("User not authenticated or token missing. Cannot fetch client token.");
    }
  }, [user, token]); // Dependencies: re-run if user or token changes

  // Handles changes in the delivery address text field
  const handleAddress = (event) => {
    setData((prev) => ({ ...prev, address: event.target.value }));
  };

  // Calculates the total price of all items in the cart
  const getTotal = () =>
    products.reduce((currentValue, nextValue) => {
      return currentValue + nextValue.count * nextValue.price;
    }, 0);

  // Handles the payment initiation when the "Pay" button is clicked
  const buy = () => {
    // Set loading state to true and clear any previous errors or success messages
    setData((prev) => ({ ...prev, loading: true, error: '', success: false }));

    // Crucial safety check: Ensure the Braintree Drop-in instance is available
    if (!data.instance) {
      setData((prev) => ({ ...prev, error: 'Payment method UI is not ready. Please try again.', loading: false }));
      console.error("Braintree instance not available when 'buy' function was called.");
      return; // Stop the function if the instance is not ready
    }

    // Request the payment method nonce from the Braintree instance
    data.instance
      .requestPaymentMethod()
      .then((res) => {
        const nonce = res.nonce; // The payment method nonce
        const paymentData = {
          paymentMethodNonce: nonce,
          amount: getTotal(), // Use the calculated total amount
        };

        // Process the payment on your backend
        processPayment(user._id, token, paymentData)
          .then((response) => {
            // Prepare data for order creation
            const createOrderData = {
              products: products,
              transaction_id: response.transaction.id,
              amount: response.transaction.amount,
              address: data.address,
            };

            // Create the order on your backend
            createOrder(user._id, token, createOrderData)
              .then(() => {
                // Clear the cart and update local state
                emptyCart(() => {
                  setRun(!run); // Trigger a refresh for components dependent on cart (e.g., Navbar cart count)
                  setData((prev) => ({
                    ...prev,
                    loading: false,
                    success: true,
                    address: '', // Clear address after successful order
                    // clientToken and instance are kept to allow immediate re-purchase if needed
                  }));
                  console.log("Order successfully created and cart emptied!");
                });
              })
              .catch((err) => {
                setData((prev) => ({ ...prev, loading: false, error: 'Failed to create order on backend.' }));
                console.error("Error creating order:", err);
              });
          })
          .catch((err) => {
            setData((prev) => ({ ...prev, loading: false, error: 'Payment processing failed on backend.' }));
            console.error("Error from processPayment backend call:", err);
          });
      })
      .catch((error) => {
        // Handle errors from Braintree's requestPaymentMethod (e.g., user closing the PayPal window)
        setData((prev) => ({ ...prev, error: error.message, loading: false }));
        console.error("Braintree requestPaymentMethod error (user likely cancelled or an issue with DropIn):", error);
      });
  };

  // Renders the Braintree Drop-in UI and related fields/button
  const showDropIn = () => {
    // Log debug info to understand component rendering flow
    console.log("--- showDropIn renders ---");
    console.log("Client Token Available:", data.clientToken !== null);
    console.log("Products in Cart:", products.length > 0);
    console.log("Braintree Instance Ready:", data.instance !== null);
    console.log("Currently Loading:", data.loading);

    // Only render DropIn UI if clientToken is present and there are products in the cart
    if (data.clientToken !== null && products.length > 0) {
      return (
        <Box sx={{ mt: 2 }}>
          <TextField
            label='Delivery Address'
            placeholder='Type your delivery address...'
            fullWidth
            multiline
            minRows={3}
            value={data.address}
            onChange={handleAddress}
            sx={{ mb: 2 }}
          />

          <DropIn
            options={{
              authorization: data.clientToken, // Pass the client token for authorization
              paypal: { flow: 'vault' },      // Configure PayPal (can add other payment methods here)
            }}
            // CRITICAL: This callback correctly receives the Braintree instance and updates state
            onInstance={(instance) => {
              console.log('Braintree DropIn instance received and setting state.');
              setData((prev) => ({ ...prev, instance: instance }));
            }}
            // Optional: Handle errors during DropIn creation
            onError={(error) => {
              setData((prev) => ({ ...prev, error: error.message, loading: false }));
              console.error("Error creating Braintree DropIn:", error);
            }}
          />

          {/* Display current debug status for instance and loading */}
          <Typography variant="caption" color="textSecondary" sx={{ mt: 1, display: 'block' }}>
            Debug: Instance Ready = {!!data.instance ? 'Yes' : 'No'} | Loading = {data.loading ? 'Yes' : 'No'} | Client Token = {!!data.clientToken ? 'Yes' : 'No'}
          </Typography>

          <Button
            onClick={buy}
            variant='contained'
            color='success'
            fullWidth
            sx={{ mt: 2 }}
            // Button is disabled if:
            // 1. A loading operation is in progress (data.loading is true)
            // 2. The Braintree Drop-in instance is not yet ready (data.instance is null)
            // 3. Address is empty (add this as a validation if required)
            disabled={data.loading || !data.instance || data.address.trim() === ''}
          >
            {data.loading ? <CircularProgress size={24} color="inherit" /> : `Pay $${getTotal()}`}
          </Button>
        </Box>
      );
    } else if (products.length === 0) {
        console.log("No products in cart, not rendering DropIn.");
        return <Alert severity="info" sx={{ mt: 2 }}>Your cart is empty. Add items to proceed to checkout.</Alert>;
    } else {
        console.log("Waiting for client token...");
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
                <CircularProgress />
                <Typography sx={{ ml: 2 }}>Loading payment options...</Typography>
            </Box>
        );
    }
  };

  return (
    <Box>
      <Typography variant='h6' gutterBottom>
        Total: ${getTotal()}
      </Typography>

      {/* Display loading spinner */}
      {data.loading && (
        <Stack alignItems='center' sx={{ mb: 2 }}>
          <CircularProgress color='primary' />
        </Stack>
      )}

      {/* Display success message */}
      {data.success && (
        <Alert severity='success' sx={{ mb: 2 }}>
          🎉 Thanks! Your payment was successful.
        </Alert>
      )}

      {/* Display error message */}
      {data.error && (
        <Alert severity='error' sx={{ mb: 2 }}>
          {data.error}
        </Alert>
      )}

      {/* Conditionally render the Drop-in UI or a Sign-in button */}
      {user && token ? ( // Check if the user is authenticated
        showDropIn()
      ) : (
        <Button
          component={Link}
          to='/signin'
          variant='contained'
          color='primary'
          fullWidth
        >
          Sign in to checkout
        </Button>
      )}
    </Box>
  );
};

export default Checkout;
