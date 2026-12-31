/** Maximum order that fits both the current building and the current economy. */
export const getAffordableTrainingCount = (
  orderLimit: number | undefined,
  cost: { gold: number; people: number } | undefined,
  availableGold: number | undefined,
  freePeople: number | undefined,
): number | undefined => {
  if (orderLimit === undefined || !Number.isSafeInteger(orderLimit) || orderLimit < 0) return undefined;
  if (orderLimit === 0) return 0;
  if (!cost) return undefined;

  const resourceLimit = (balance: number | undefined, unitCost: number) => {
    if (!Number.isSafeInteger(unitCost) || unitCost < 0) return undefined;
    if (unitCost === 0) return orderLimit;
    if (balance === undefined || !Number.isFinite(balance) || balance < 0 || balance > Number.MAX_SAFE_INTEGER) return undefined;
    // The server exposes floored gold and the game displays floored free people.
    // Per-unit prices are integers; flooring first keeps the limit conservative.
    return Math.floor(Math.floor(balance) / unitCost);
  };
  const goldLimit = resourceLimit(availableGold, cost.gold);
  const peopleLimit = resourceLimit(freePeople, cost.people);
  if (goldLimit === undefined || peopleLimit === undefined) return undefined;
  return Math.min(orderLimit, goldLimit, peopleLimit);
};
