import { beforeEach, describe, expect, it } from "vitest";
import { readPinnedContactIds, togglePinnedContact } from "./pinnedContacts";

describe("pinnedContacts", () => {
  beforeEach(() => localStorage.clear());

  it("keeps pins scoped to the current account", () => {
    togglePinnedContact("account-a", "contact-1");

    expect(readPinnedContactIds("account-a")).toEqual(["contact-1"]);
    expect(readPinnedContactIds("account-b")).toEqual([]);
  });

  it("adds and removes a pinned contact", () => {
    togglePinnedContact("account-a", "contact-1");
    togglePinnedContact("account-a", "contact-2");
    expect(readPinnedContactIds("account-a")).toEqual(["contact-2", "contact-1"]);

    togglePinnedContact("account-a", "contact-1");
    expect(readPinnedContactIds("account-a")).toEqual(["contact-2"]);
  });
});
