// Utility Functions for Student Innovation Showcase Platform

/**
 * Generate a unique Organization ID
 * Format: ORG-YYYYMMDDHHMMSS-XXX (e.g., ORG-20260202121015-A7X)
 */
function generateOID() {
  const timestamp = new Date().toISOString()
    .replace(/[-:T.Z]/g, '')
    .substring(0, 14); // YYYYMMDDHHMMSS

  const randomSuffix = Math.random()
    .toString(36)
    .substring(2, 5)
    .toUpperCase();

  return `ORG-${timestamp}-${randomSuffix}`;
}

/**
 * Generate a secure random password
 * Format: PREFIX_XXXXXXXX (e.g., OA_xK9pL2mN)
 * @param {string} prefix - Prefix for the password (default: 'OA')
 */
function generatePassword(prefix = 'OA') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let password = `${prefix}_`;

  for (let i = 0; i < 8; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }

  return password;
}

/**
 * Generate a Department Access Code (DAC)
 * Format: DAC-XXXX-XXXX (e.g., DAC-A7B2-9X4Y)
 */
function generateDAC() {
  const segment = () => Math.random().toString(36).substring(2, 6).toUpperCase();
  return `DAC-${segment()}-${segment()}`;
}

/**
 * Generate a unique Auth UID for faculty/project guides
 * Format: MEC#### (e.g., MEC1234, MEC5678)
 */
function generateAuthUID() {
  const randomNum = Math.floor(1000 + Math.random() * 9000); // 4-digit number
  return `MEC${randomNum}`;
}

/**
 * Validate email format
 * @param {string} email - Email to validate
 * @returns {boolean} - True if valid
 */
function validateEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validate password strength
 * Requirements: At least 8 characters, 1 uppercase, 1 lowercase, 1 number
 * @param {string} password - Password to validate
 * @returns {object} - { valid: boolean, message: string }
 */
function validatePassword(password) {
  if (password.length < 8) {
    return {
      valid: false,
      message: 'Password must be at least 8 characters long'
    };
  }

  if (!/[A-Z]/.test(password)) {
    return {
      valid: false,
      message: 'Password must contain at least one uppercase letter'
    };
  }

  if (!/[a-z]/.test(password)) {
    return {
      valid: false,
      message: 'Password must contain at least one lowercase letter'
    };
  }

  if (!/[0-9]/.test(password)) {
    return {
      valid: false,
      message: 'Password must contain at least one number'
    };
  }

  return { valid: true, message: '' };
}

/**
 * Format date for display
 * @param {Date|string} date - Date to format
 * @returns {string} - Formatted date (e.g., "Feb 2, 2026")
 */
function formatDate(date) {
  const d = new Date(date);
  const options = { year: 'numeric', month: 'short', day: 'numeric' };
  return d.toLocaleDateString('en-US', options);
}

/**
 * Show notification to user
 * @param {string} message - Notification message
 * @param {string} type - Type: 'success', 'error', 'warning', 'info'
 */
function showNotification(message, type = 'info') {
  // Remove any existing notifications
  const existing = document.querySelector('.notification');
  if (existing) {
    existing.remove();
  }

  // Create notification element
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;

  const header = document.createElement('div');
  header.className = 'notification-header';
  header.textContent = type.charAt(0).toUpperCase() + type.slice(1);

  const body = document.createElement('div');
  body.className = 'notification-body';
  body.textContent = message;

  notification.appendChild(header);
  notification.appendChild(body);

  document.body.appendChild(notification);

  // Auto-remove after 4 seconds
  setTimeout(() => {
    notification.style.animation = 'slideIn 0.3s ease-out reverse';
    setTimeout(() => notification.remove(), 300);
  }, 4000);
}

/**
 * Get current user from session
 * @returns {object|null} - User object or null if not logged in
 */
function getCurrentUser() {
  const sessionUser = localStorage.getItem('currentUser');
  return sessionUser ? JSON.parse(sessionUser) : null;
}

/**
 * Check if user is authenticated
 * @returns {boolean} - True if authenticated
 */
function isAuthenticated() {
  return getCurrentUser() !== null;
}

/**
 * Clear current session
 */
function clearSession() {
  localStorage.removeItem('currentUser');
}

/**
 * Store data in localStorage
 * @param {string} key - Storage key
 * @param {any} data - Data to store
 */
function storeData(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

/**
 * Retrieve data from localStorage
 * @param {string} key - Storage key
 * @returns {any} - Retrieved data or null
 */
function retrieveData(key) {
  const data = localStorage.getItem(key);
  return data ? JSON.parse(data) : null;
}
