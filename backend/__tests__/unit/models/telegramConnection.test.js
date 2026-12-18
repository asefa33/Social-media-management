const TelegramConnection = require("../../../models/TelegramConnection");

describe("TelegramConnection indexes", () => {
  it("has one unique companyId index and keeps its status index", () => {
    const indexes = TelegramConnection.schema.indexes();
    const companyIndexes = indexes.filter(([keys]) => keys.companyId === 1);

    expect(companyIndexes).toHaveLength(1);
    expect(companyIndexes[0][1].unique).toBe(true);
    expect(indexes).toContainEqual([
      { status: 1, updatedAt: -1 },
      expect.any(Object),
    ]);
  });
});
