export const CONSENT_KEY = '1scrum_storageConsent';

export function hasConsent() {
  return localStorage.getItem(CONSENT_KEY) === 'accepted';
}

export function acceptConsent() {
  localStorage.setItem(CONSENT_KEY, 'accepted');
}

export function rejectConsent() {
  // Don't persist — ask again next visit
  window.location.href = 'https://www.google.com/search?q=cute+kittens';
}
