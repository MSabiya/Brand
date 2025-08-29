import { API } from '../config';
import queryString from 'query-string';

// Helper function to handle API responses and errors consistently
const handleResponse = async (response) => {
  if (!response.ok) {
    // If response is not OK (e.g., 4xx or 5xx status code)
    // Try to parse error message from JSON, otherwise use status text
    const errorData = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(errorData.error || errorData.message || 'Something went wrong on the server.');
  }
  return response.json();
};

// Helper function to log and re-throw errors consistently
const handleError = (err) => {
  console.error("API call failed:", err);
  throw err; // Re-throw the error so it can be caught by the calling component
};

export const getProducts = (sortBy) => {
  return fetch(`${API}/products?sortBy=${sortBy}&order=desc&limit=6`, {
    method: 'GET',
  })
    .then(handleResponse)
    .catch(handleError);
};

export const getCategories = () => {
  return fetch(`${API}/categories`, {
    method: 'GET',
  })
    .then(handleResponse)
    .catch(handleError);
};

export const getFilteredProducts = (skip, limit, filters = {}) => {
  const data = {
    limit,
    skip,
    filters,
  };
  return fetch(`${API}/products/by/search`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
    .then(handleResponse)
    .catch(handleError);
};

export const list = (params) => {
  const query = queryString.stringify(params);
  // console.log('query', query); // Removed this line to prevent console spam
  return fetch(`${API}/products/search?${query}`, {
    method: 'GET',
  })
    .then(handleResponse)
    .catch(handleError);
};

export const read = (productId) => {
  return fetch(`${API}/product/${productId}`, {
    method: 'GET',
  })
    .then(handleResponse)
    .catch(handleError);
};

export const listRelated = (productId) => {
  return fetch(`${API}/products/related/${productId}`, {
    method: 'GET',
  })
    .then(handleResponse)
    .catch(handleError);
};

export const getBraintreeClientToken = (userId, token) => {
  return fetch(`${API}/braintree/getToken/${userId}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json', // Not strictly needed for GET but harmless
      Authorization: `Bearer ${token}`,
    },
  })
    .then(handleResponse)
    .catch(handleError);
};

export const processPayment = (userId, token, paymentData) => {
  return fetch(`${API}/braintree/payment/${userId}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(paymentData),
  })
    .then(handleResponse)
    .catch(handleError);
};

export const createOrder = (userId, token, createOrderData) => {
  return fetch(`${API}/order/create/${userId}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ order: createOrderData }), // Assuming backend expects { order: ... }
  })
    .then(handleResponse)
    .catch(handleError);
};
