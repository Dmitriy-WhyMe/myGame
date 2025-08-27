// Function to get current time in Moscow timezone (UTC+3)
export const getCurrentMoscowTime = () => {
  const now = new Date();
  // Moscow is UTC+3, so we add 3 hours to UTC time
  return new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 3 * 60 * 60 * 1000);
};
