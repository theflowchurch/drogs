import { test } from "node:test";
import assert from "node:assert/strict";
import {
  feesOf, AMOUNTS,
  emptyState,
  applyAction,
  visibleState,
  parseRoster,
  validateProfile,
  STORAGE_KEY,
  referenceIndex,
  referenceMatches,
  directoryPeople,
  publicRoll,
  publicOverlay,
  overlayReferences,
  registeredBishops,
  broadcastRecipients,
  catalogOf,
  groupOf,
  signupOf,
  denominationListed,
  logoFor,
  whatsappNumber,
  nearMatches,
  namesAlike,
  titleFor,
  withStanding,
  splitName,
  bySurname,
  placeOf,
  caps,
  inGoodStanding,
} from "../../src/registration/model.mjs";
// Older tests expect a saved change on the record at once; the 30-minute delay (19 Nov) has its own test.
import { setChangeDelay } from '../../src/registration/model.mjs'; setChangeDelay(0);
const bishop = { id: "b1", email: "bishop@example.com" },
  other = { id: "b2", email: "other@example.com" },
  pastor = { id: "p1", email: "john@example.com" },
  office = { id: "office", email: "office@example.com", office: true };
const profile = (actor, role = "pastor", name = "John Doe") => ({
  role,
  name,
  firstName: name.split(" ")[0],
  lastName: name.split(" ").slice(1).join(" ") || "Name",
  denomination: "First Love Church",
  country: "Ghana",
  city: "Accra",
  gender: "male",
  church: "Grace", yearAppointed: "2010", yearOrdained: "2014", yearConsecrated: "2020", photoConfirmed: true,
  consentedAt: "2026-09-29T08:00:00.000Z",
  email: actor.email,
  phone: "+233201234567",
  dob: "1990-02-01",
  church: "Grace",
  organization: "First Love",
  photo: `${actor.id}/portrait/image.jpg`,
  bishopId: "B1",
  bishopFirstName: "Ama",
  bishopLastName: "Bishop",
});
function setup() {
  let s = emptyState();
  s = applyAction(s, bishop, "submit", profile(bishop, "bishop", "Ama Bishop"));
  s = applyAction(s, office, "approveBishop", {
    userId: bishop.id,
    referenceId: "B1",
  });
  return s;
}
test("fresh registration has a separate storage key and zero counts", () => {
  assert.notEqual(STORAGE_KEY, "drogs-2027");
  assert.equal(emptyState().registrations.length, 0);
  assert.equal(emptyState().profiles.length, 0);
});
test("a bishop cannot self-approve but may list pastors while pending", () => {
  let s = applyAction(
    emptyState(),
    bishop,
    "submit",
    profile(bishop, "bishop"),
  );
  assert.throws(
    () => applyAction(s, bishop, "approveBishop", { userId: "b1" }),
    /Office/,
  );
  assert.throws(
    () =>
      applyAction(s, bishop, "addRoster", {
        rows: [{ name: "John", dob: "01/02/1990" }],
      }),
    /full name/,
  );
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "01/02/1990" }],
  });
  assert.equal(s.rosters.length, 1, "a pending bishop's list is accepted");
  // A bishop asked to resubmit may edit once; a denied bishop drops off.
  s = applyAction(s, office, "reviewBishop", { userId: "b1", decision: "resubmit", note: "Please use the red jacket photo." });
  assert.equal(s.registrations[0].status, "pending");
  s = applyAction(s, bishop, "update", { ...profile(bishop, "bishop"), city: "Tema" });
  assert.equal(s.registrations[0].data.city, "Tema");
  assert.equal(s.registrations[0].resubmit, false, "answering the office clears the resubmit flag");
  s = applyAction(s, office, "reviewBishop", { userId: "b1", decision: "denied", note: "Not a bishop of this fellowship." });
  assert.equal(s.registrations[0].status, "denied");
  assert.throws(() => applyAction(s, bishop, "addRoster", { rows: [{ name: "Ama Owusu", dob: "02/02/1990" }] }), /Submit your bishop registration/);
});
test("unmatched pastor is Unclaimed but can already send payment proof; linked pastor is confirmed", () => {
  let s = setup();
  assert.throws(
    () => applyAction(s, pastor, "payment", { proof: "a", nonrefundable: true, transactionId: "TX-TEST-0001" }),
    /Submit your registration/,
  );
  s = applyAction(s, pastor, "submit", profile(pastor));
  assert.equal(s.registrations.at(-1).status, "unclaimed");
  s = applyAction(s, pastor, "payment", { proof: "a", nonrefundable: true, transactionId: "TX-TEST-0000" });
  assert.equal(s.registrations.at(-1).payment, "pending", "proof accepted while still unclaimed");
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "01/02/1990", email: pastor.email }],
  });
  assert.equal(s.registrations.at(-1).status, "confirmed");
  assert.equal(s.registrations.at(-1).amount, 20);
  s = applyAction(s, pastor, "payment", { proof: "p1/receipt/a.jpg", nonrefundable: true, transactionId: "TX-TEST-0001" });
  assert.equal(s.registrations.at(-1).payment, "pending");
  assert.throws(
    () => applyAction(s, pastor, "reviewPayment", { result: "verified" }),
    /Office/,
  );
  s = applyAction(s, office, "reviewPayment", {
    userId: "p1",
    result: "verified",
  });
  assert.equal(s.registrations.at(-1).payment, "verified");
});
test("a name on an earlier list waits for the bishop to confirm (17 Nov); confirming uses that line", () => {
  let s = setup();
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "Jon Doe", dob: "02/01/1990" }],
  });
  s.rosters.forEach((r) => { r.createdAt = '2000-01-01T00:00:00.000Z'; }); // the list was made before the pastor registered
  s = applyAction(s, pastor, "submit", profile(pastor));
  assert.equal(s.registrations.at(-1).status, "unclaimed", "a list made earlier never confirms on its own");
  s = applyAction(s, bishop, "claim", { userId: "p1" });
  assert.equal(s.registrations.at(-1).status, "confirmed");
  assert.equal(s.rosters.length, 1, "the spelling slip on the list is the same line");
  s = setup();
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "Jon Doe", dob: "14/07/1988" }],
  });
  s = applyAction(s, pastor, "submit", profile(pastor));
  assert.equal(s.registrations.at(-1).status, "unclaimed");
  assert.throws(
    () => applyAction(s, other, "claim", { userId: "p1" }),
    /selected bishop|must be approved/,
  );
  s = applyAction(s, bishop, "claim", {
    userId: "p1",
    rosterId: s.rosters[0].id,
  });
  assert.equal(s.registrations.at(-1).status, "confirmed");
  assert.equal(s.rosters.length, 1);
  assert.throws(
    () => applyAction(s, bishop, "claim", { userId: "p1" }),
    /no longer/,
  );
});
test("the same person twice on one list is kept once", () => {
  const s = applyAction(setup(), bishop, "addRoster", {
    rows: [
      { name: "John Doe", dob: "01/02/1990" },
      { name: "John K Doe", dob: "02/02/1990" },
    ],
  });
  assert.equal(s.rosters.filter((r) => r.status === "active").length, 1);
});
test("removal preserves payment and next cycle has fresh counts and no copied payment", () => {
  let s = setup();
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "01/02/1990", email: pastor.email }],
  });
  s.rosters.forEach((r) => { r.createdAt = '2000-01-01T00:00:00.000Z'; }); // the list was made before the pastor registered
  s = applyAction(s, pastor, "submit", profile(pastor));
  s = applyAction(s, bishop, "claim", { userId: pastor.id });
  s = applyAction(s, pastor, "payment", { proof: "p1/receipt/a", nonrefundable: true, transactionId: "TX-TEST-0001" });
  s = applyAction(s, bishop, "removeRoster", {
    id: s.rosters[0].id,
    reason: "Dismissed",
  });
  assert.equal(s.registrations.at(-1).status, "removed");
  assert.equal(s.registrations.at(-1).payment, "pending");
  const old = structuredClone(s.registrations);
  s = applyAction(s, office, "openYear", { year: 2028 });
  assert.deepEqual(s.registrations, old);
  assert.equal(s.registrations.filter((r) => r.year === 2028).length, 0);
  s = applyAction(s, bishop, "carryRoster");
  assert.equal(s.rosters.filter((r) => r.year === 2028).length, 0);
  s = applyAction(s, pastor, "submit", profile(pastor));
  assert.equal(s.registrations.at(-1).payment, "unpaid");
  assert.equal(s.registrations.at(-1).status, "unclaimed");
});
test("wrong bishop list never matches, drafts and unrelated profiles remain private", () => {
  let s = setup();
  s = applyAction(s, other, "submit", profile(other, "bishop", "Other"));
  s = applyAction(s, office, "approveBishop", {
    userId: "b2",
    referenceId: "B2",
  });
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "01/02/1990", email: pastor.email }],
  });
  s = applyAction(s, pastor, "save", { ...profile(pastor), bishopId: "B2" });
  assert.equal(visibleState(s, other, []).registrations.length, 1);
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "B2" });
  assert.equal(s.registrations.at(-1).status, "unclaimed");
  assert.equal(visibleState(s, bishop, []).registrations.length, 1);
  assert.equal(visibleState(s, pastor, []).profiles.length, 1);
});
test("failed bulk import is atomic, duplicates and invalid birth dates rejected", () => {
  const s = setup();
  assert.throws(() =>
    applyAction(s, bishop, "addRoster", {
      rows: [{ name: "Valid Person", dob: "01/02/1990" }, { name: "Invalid Person", dob: "31/02/1990" }],
    }),
    /date of birth/,
  );
  assert.equal(s.rosters.length, 0);
  assert.throws(() =>
    validateProfile({ ...profile(pastor), dob: "1990-02-31" }, pastor.email),
  );
  // Spreadsheets give full name, date of birth (day/month/year), then optional email and phone.
  assert.deepEqual(
    parseRoster('name,date of birth,email,phone\n"Doe, John",14/03/1985,john@example.com,\nAma Owusu\t3.4.90'),
    [
      { name: "Doe, John", dob: "1985-03-14", email: "john@example.com", phone: "" },
      { name: "Ama Owusu", dob: "1990-04-03", email: "", phone: "" },
    ],
  );
});

test("new form enforces split names, location, organization denomination and attire acknowledgement", () => {
  const p = profile(pastor);
  for (const field of ["firstName", "lastName", "country", "city"])
    assert.throws(() => validateProfile({ ...p, [field]: "" }, pastor.email));
  assert.throws(
    () =>
      validateProfile({ ...p, denomination: "Invented Church" }, pastor.email),
    /denomination/,
  );
  // Organisations with no list keep their own denomination (18 Nov).
  for (const [organization, denomination] of [["DHMM", ""], ["FLOW", "FLOW"], ["HJC", "Healing Jesus Campaign"]])
    assert.equal(
      validateProfile({ ...p, organization }, pastor.email).denomination,
      denomination,
    );
  assert.throws(
    () =>
      applyAction(setup(), pastor, "submit", { ...p, photoConfirmed: false }),
    /Confirm your photo/,
  );
});
test("confirming an existing record updates it, and the directory marks who is updated", () => {
  // A bishop whose annual list names a pastor DROGS already holds, with a new email.
  const references = [
    {
      id: "B1",
      role: "bishop",
      name: "Ama Bishop",
      title: "Bishop",
      organization: "First Love",
      denomination: "First Love Church",
      city: "Accra",
      country: "Ghana",
      email: "old-bishop@example.com",
      phone: "+233200000001",
    },
    {
      id: "P7",
      role: "pastor",
      name: "John Doe",
      title: "Pastor",
      organization: "First Love",
      denomination: "First Love Church",
      city: "Kumasi",
      country: "Ghana",
      email: "old-john@example.com",
      phone: "00233 20 123 4567",
    },
    {
      id: "P8",
      role: "pastor",
      name: "Never Listed",
      title: "Pastor",
      organization: "First Love",
      denomination: "First Love Church",
      city: "Tema",
      country: "Ghana",
      email: "quiet@example.com",
      phone: "+233201111111",
    },
  ];
  let s = setup();
  s = applyAction(s, bishop, "addRoster", {
    rows: [
      { name: "John Doe", dob: "01/02/1990", email: "john@example.com", phone: "+233201234567" },
    ],
  });
  const row = s.rosters[0];
  const index = referenceIndex(references);
  const matches = referenceMatches(index, row);
  assert.deepEqual(
    matches.map((m) => m.reference.id),
    ["P7"],
    "the existing record is offered by name",
  );
  assert.equal(
    matches[0].contactMatch,
    true,
    "the same number written differently still matches",
  );

  const before = directoryPeople(s, references);
  assert.equal(before.find((p) => p.id === "P7").updated, false);
  assert.equal(before.find((p) => p.id === "P7").email, "old-john@example.com");
  assert.equal(before.find((p) => p.id === "B1").updated, true, "the bishop registered");

  // Only the supervising bishop or the office confirms the match.
  assert.throws(
    () =>
      applyAction(s, other, "linkReference", {
        rosterId: row.id,
        referenceId: "P7",
      }),
    /bishop or office/,
  );
  s = applyAction(s, bishop, "linkReference", {
    rosterId: row.id,
    referenceId: "P7",
  });
  const after = directoryPeople(s, references);
  const john = after.find((p) => p.id === "P7");
  assert.equal(john.updated, true);
  assert.equal(john.claimed, true);
  assert.equal(john.email, "john@example.com", "our record now holds the new email");
  assert.equal(john.recorded.email, "old-john@example.com", "the previous email stays visible");
  assert.equal(after.find((p) => p.id === "P8").claimed, false, "nobody has claimed P8");

  // The same existing record cannot be confirmed for two people in one cycle.
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "09/09/1975", email: "other-john@example.com" }],
  });
  const second = s.rosters.find((r) => r.email === "other-john@example.com");
  assert.throws(
    () =>
      applyAction(s, bishop, "linkReference", {
        rosterId: second.id,
        referenceId: "P7",
      }),
    /already confirmed/,
  );
});
test("a pastor must pick a registered bishop and is matched or left for that bishop", () => {
  let s = setup();
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "01/02/1990" }],
  });
  assert.throws(
    () => applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "" }),
    /Choose your bishop/,
  );
  assert.deepEqual(
    visibleState(s, pastor, []).bishops.map((b) => b.id),
    ["B1"],
    "only registered bishops are offered",
  );
  s.rosters.forEach((r) => { r.createdAt = '2000-01-01T00:00:00.000Z'; }); // the list was made before the pastor registered
  s = applyAction(s, pastor, "submit", profile(pastor));
  assert.equal(s.registrations.find((r) => r.userId === pastor.id).status, "unclaimed");
  s = applyAction(s, bishop, "claim", { userId: pastor.id });
  assert.equal(s.registrations.find((r) => r.userId === pastor.id).status, "confirmed");

  // Not on the bishop's list: floats in that bishop's Unclaimed until they confirm.
  const lone = { id: "p2", email: "mary@example.com" };
  s = applyAction(s, lone, "submit", profile(lone, "pastor", "Mary Owusu"));
  assert.equal(s.registrations.find((r) => r.userId === lone.id).status, "unclaimed");
  assert.ok(visibleState(s, bishop, []).registrations.some((r) => r.userId === lone.id));
  assert.ok(!visibleState(s, other, []).registrations.some((r) => r.userId === lone.id));
  s = applyAction(s, bishop, "claim", { userId: lone.id });
  assert.equal(s.registrations.find((r) => r.userId === lone.id).status, "confirmed");
});
test("saving an unpaid draft updates its amount to the current fee", () => {
  let s = setup();
  s.fees = { bishop: 100, pastor: 50 };
  s = applyAction(s, pastor, "save", profile(pastor));
  s = applyAction(s, office, "setFees", { bishop: 100, pastor: 30 });
  s = applyAction(s, pastor, "save", profile(pastor));
  assert.equal(s.registrations.find(r => r.userId === pastor.id).amount, 30);
});

test("a mobile-money Transaction ID pays for one person only", () => {
  let s = setup();
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "01/02/1990", email: pastor.email }, { name: "Nina Masuku", dob: "03/03/1991" }],
  });
  s = applyAction(s, pastor, "submit", profile(pastor));
  assert.throws(
    () => applyAction(s, pastor, "payment", { proof: "p1/receipt/a.jpg", nonrefundable: true, transactionId: "12" }),
    /Transaction ID/,
  );
  s = applyAction(s, pastor, "payment", { proof: "p1/receipt/a.jpg", nonrefundable: true, transactionId: " mp2409.1234.a1 " });
  const paid = s.registrations.find((r) => r.userId === pastor.id);
  assert.equal(paid.payment, "pending");
  assert.equal(paid.transactionId, "MP2409.1234.A1", "stored trimmed and upper-cased");
  const twin = { id: "p2", email: "nina@example.com" };
  s = applyAction(s, twin, "submit", { ...profile(twin, "pastor", "Nina Masuku"), dob: "1991-03-03", email: twin.email });
  assert.throws(
    () => applyAction(s, twin, "payment", { proof: "p2/receipt/a.jpg", nonrefundable: true, transactionId: "MP2409.1234.A1" }),
    /already been used/,
  );
});
test("the public roll lists only confirmed people and the office can pick the photo", () => {
  const references = [
    { id: "B1", role: "bishop", name: "Ama Bishop", title: "Bishop", organization: "First Love", denomination: "First Love Church", city: "Accra", country: "Ghana", image: "assets/bishops/001.jpg", email: "old@example.com", phone: "+233200000001" },
  ];
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Kofi Unknown"), referenceId: "B1" }, undefined, references);
  assert.equal(s.registrations[0].data.referenceId, "", "a record with another name is not linked");
  assert.equal(publicRoll(s, references).length, 0, "a pending bishop is not on the roll");
  s = applyAction(s, office, "approveBishop", { userId: bishop.id, referenceId: "B1" });
  s.registrations[0].payment = "verified"; // paid (good standing needs the fee confirmed)
  const roll = publicRoll(s, references);
  assert.equal(roll.length, 1);
  assert.equal(roll[0].photo, "", "our existing photo shows by default, not the member's upload");
  assert.equal(roll[0].image, "assets/bishops/001.jpg");
  assert.equal(roll[0].email, undefined, "no contact details on the roll");
  assert.equal(directoryPeople(s, references).find((p) => p.id === "B1").updated, true);
  assert.throws(() => applyAction(s, bishop, "choosePhoto", { userId: bishop.id, source: "reference" }), /Office/);
  s = applyAction(s, office, "choosePhoto", { userId: bishop.id, source: "upload" });
  assert.equal(publicRoll(s, references)[0].photo, profile(bishop).photo, "the office can choose to show the upload");
  s = applyAction(s, office, "choosePhoto", { userId: bishop.id, source: "reference" });
  const shown = directoryPeople(s, references).find((p) => p.id === "B1");
  assert.equal(shown.photo, "", "the office directory shows the existing photo too");
  assert.equal(shown.image, "assets/bishops/001.jpg");
  const chosen = publicRoll(s, references)[0];
  assert.equal(chosen.image, "assets/bishops/001.jpg");
  assert.equal(chosen.photo, "");
});

test("a registration cannot be submitted without consent to the public listing", () => {
  assert.throws(
    () => applyAction(emptyState(), pastor, "submit", { ...profile(pastor), consentedAt: "" }),
    /consent/,
  );
  // Reviewing (full validation) does not need consent yet; it comes on that screen.
  assert.ok(validateProfile({ ...profile(pastor), consentedAt: "" }, pastor.email));
  assert.equal(validateProfile(profile(pastor), pastor.email).consentedAt, "2026-09-29T08:00:00.000Z");
});
test("names are alike across order, missing middle names and small typos", () => {
  assert.ok(namesAlike("Nina Masuko", "Nely Nina Masuku"));
  assert.ok(namesAlike("Masuku Nina", "Nina Masuku"));
  assert.ok(namesAlike("Henry Asare Duah", "Henry Asare-Duah"));
  assert.ok(!namesAlike("Nina Masuku", "Brian Masuku"), "a different first name is a different person");
  assert.ok(namesAlike("J Smith", "John Smith"), "an initial stands in for a word");
  assert.ok(!namesAlike("Kent Njeru", "Farrell N.K.A Bruce"), "initials in the longer name are not wildcards");
  assert.ok(!namesAlike("Nina", "Nina Masuku"), "one word is never enough");
});

test("a submitted profile stays editable, but status and payment are untouched", () => {
  let s = setup();
  s = applyAction(s, bishop, "addRoster", { rows: [{ name: "John Doe", dob: "01/02/1990" }] });
  s.rosters.forEach((r) => { r.createdAt = '2000-01-01T00:00:00.000Z'; }); // the list was made before the pastor registered
  s = applyAction(s, pastor, "submit", profile(pastor));
  s = applyAction(s, bishop, "claim", { userId: pastor.id });
  s = applyAction(s, pastor, "update", { city: "Kumasi", photoConfirmed: true });
  const r = s.registrations.find((x) => x.userId === pastor.id);
  assert.equal(r.data.city, "Kumasi");
  assert.equal(r.status, "confirmed", "still matched under the same bishop");
  assert.equal(r.payment, "unpaid");
});

test("female bishops are addressed by their organization's title", () => {
  assert.equal(titleFor({ role: "bishop", gender: "female", organization: "United Denominations" }), "Episcopal Sister");
  assert.equal(titleFor({ role: "bishop", gender: "female", organization: "First Love" }), "Mother");
  assert.equal(titleFor({ role: "bishop", gender: "male", organization: "First Love" }), "Bishop");
  assert.equal(titleFor({ role: "pastor", gender: "female", organization: "First Love" }), "Pastor");
  assert.equal(titleFor({ role: "pastor", gender: "male", title: "Rev." }), "Rev.");
  assert.equal(titleFor({ role: "pastor", gender: "female", title: "Lady Rev." }), "Lady Rev.");
  assert.equal(titleFor({ role: "pastor", gender: "male", title: "Lady Rev." }), "Pastor", "Lady Rev. is for women");
  assert.equal(titleFor({ role: "bishop", gender: "male", title: "Rev." }), "Bishop", "a bishop's title is not chosen");
  assert.equal(validateProfile({ ...profile(pastor), title: "Rev." }, pastor.email).title, "Rev.");
  assert.equal(validateProfile({ ...profile(pastor), title: "Archdeacon" }, pastor.email).title, "");
  assert.throws(() => validateProfile({ ...profile(pastor), gender: "" }, pastor.email), /male or female/);
});
test("a pastor under a pending bishop waits; once the office confirms the bishop with a reference, the bishop confirms them", () => {
  let s = applyAction(emptyState(), bishop, "submit", profile(bishop, "bishop", "Ama Bishop"));
  s = applyAction(s, bishop, "addRoster", { rows: [{ name: "John Doe", dob: "01/02/1990" }] });
  s.rosters.forEach((r) => { r.createdAt = '2000-01-01T00:00:00.000Z'; }); // the list was made before the pastor registered
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: bishop.id });
  assert.equal(s.registrations.at(-1).status, "unclaimed");
  s = applyAction(s, office, "approveBishop", { userId: bishop.id, referenceId: "B1" });
  s = applyAction(s, bishop, "claim", { userId: pastor.id });
  const reg = s.registrations.find((r) => r.userId === pastor.id);
  assert.equal(reg.status, "confirmed");
  assert.equal(reg.data.bishopId, "B1", "the pastor follows the bishop's new key");
  reg.payment = "verified";
  const roll = publicRoll(s, [{ id: "B1", role: "bishop", name: "Ama Bishop", title: "Bishop", organization: "First Love", denomination: "First Love Church", image: "", city: "Accra", country: "Ghana" }]);
  assert.ok(roll.some((p) => p.role === "pastor" && p.name === "John Doe"), "the pastor keeps their own public card");
});
test("a pastor removed from the list by mistake is matched again when re-added", () => {
  let s = setup();
  s = applyAction(s, bishop, "addRoster", { rows: [{ name: "John Doe", dob: "01/02/1990" }] });
  s.rosters.forEach((r) => { r.createdAt = '2000-01-01T00:00:00.000Z'; }); // the list was made before the pastor registered
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "B1" });
  s = applyAction(s, bishop, "claim", { userId: pastor.id });
  assert.equal(s.registrations.at(-1).status, "confirmed");
  s = applyAction(s, bishop, "removeRoster", { id: s.rosters[0].id, reason: "Transferred" });
  assert.equal(s.registrations.at(-1).status, "removed");
  s = applyAction(s, bishop, "addRoster", { rows: [{ name: "John Doe", dob: "01/02/1990" }] });
  assert.equal(s.registrations.at(-1).status, "confirmed");
  assert.equal(s.rosters.filter((r) => r.status === "active" && r.pastorId === pastor.id).length, 1);
});
test("a header row without digits is skipped whatever it says", () => {
  assert.deepEqual(parseRoster("Full Name,Date of Birth\nJohn Doe,01/02/1990").map((r) => r.name), ["John Doe"]);
  assert.deepEqual(parseRoster("Pastor,Date of birth\nJohn Doe,01/02/1990").map((r) => r.name), ["John Doe"]);
  assert.equal(parseRoster("John Doe,01/02/1990").length, 1, "a single data row is not a header");
});
test("a pastor confirmed by hand gets a row with a date of birth so a later upload does not duplicate them", () => {
  let s = setup();
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "B1" });
  assert.equal(s.registrations.at(-1).status, "unclaimed");
  s = applyAction(s, bishop, "claim", { userId: pastor.id });
  assert.equal(s.rosters[0].dob, profile(pastor).dob);
  s = applyAction(s, bishop, "addRoster", { rows: [{ name: "John Doe", dob: "01/02/1990" }] });
  assert.equal(s.rosters.filter((r) => r.status === "active").length, 1, "the upload is recognised as the same person");
});

test("unclaimed pastors are flagged yellow when the list nearly matches, red when it does not", () => {
  let s = setup();
  s = applyAction(s, bishop, "addRoster", {
    rows: [{ name: "John Doe", dob: "05/05/1980" }, { name: "Mary Owusu", dob: "01/02/1990" }],
  });
  // Same name as the list, but the birthday differs → yellow, pointing at John's row.
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "B1" });
  const reg = s.registrations.find((r) => r.userId === pastor.id);
  assert.equal(reg.status, "unclaimed");
  assert.deepEqual(nearMatches(s, reg).map((m) => [m.row.name, m.reason]), [["John Doe", "name"]]);
  // Same birthday and first name, married surname → yellow, pointing at Mary's row.
  const mary = { id: "p3", email: "mary@example.com" };
  s = applyAction(s, mary, "submit", { ...profile(mary, "pastor", "Mary Mensah"), dob: "1990-02-01", email: mary.email, bishopId: "B1" });
  assert.deepEqual(nearMatches(s, s.registrations.find((r) => r.userId === mary.id)).map((m) => [m.row.name, m.reason]), [["Mary Owusu", "first"]]);
  // Nothing like them on the list → red.
  const kojo = { id: "p4", email: "kojo@example.com" };
  s = applyAction(s, kojo, "submit", { ...profile(kojo, "pastor", "Kojo Denzel"), dob: "1985-09-09", email: kojo.email, bishopId: "B1" });
  assert.deepEqual(nearMatches(s, s.registrations.find((r) => r.userId === kojo.id)), []);
});

test("WhatsApp numbers are stored in international form without the trunk zero", () => {
  assert.equal(whatsappNumber("+233 024 123 4567", "Ghana"), "+233241234567", "zero after the code is dropped");
  assert.equal(whatsappNumber("0241234567", "Ghana"), "+233241234567", "local form takes the country's code");
  assert.equal(whatsappNumber("233241234567", "Ghana"), "+233241234567", "bare digits with the code are accepted");
  assert.equal(whatsappNumber("00233241234567", ""), "+233241234567", "00 prefix is the same as +");
  assert.equal(whatsappNumber("+44 7700 900123", "United Kingdom"), "+447700900123");
  assert.equal(whatsappNumber("+1 702 945 8407", "United States"), "+17029458407", "a 1 code never loses a digit");
  assert.equal(whatsappNumber("0241234567", ""), "", "a local number without a known country cannot be placed");
  assert.equal(whatsappNumber("12345", "Ghana"), "", "too short");
  const p = validateProfile({ ...profile(pastor), phone: "024 123 4567", country: "Ghana" }, pastor.email);
  assert.equal(p.phone, "+233241234567");
  assert.throws(() => validateProfile({ ...profile(pastor), phone: "0241234567", country: "Atlantis" }, pastor.email), /country code/);
});

test("the office can edit any detail of a registration and the change is recorded", () => {
  let s = setup();
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "B1" });
  s = applyAction(s, office, "officeEdit", { userId: pastor.id, data: { lastName: "Doe-Mensah", city: "Kumasi", phone: "024 999 8888", country: "Ghana" } });
  const r = s.registrations.find((x) => x.userId === pastor.id);
  assert.equal(r.data.name, "John Doe-Mensah");
  assert.equal(r.data.city, "Kumasi");
  assert.equal(r.data.phone, "+233249998888", "phone normalised like any member's");
  assert.equal(s.profiles.find((p) => p.id === pastor.id).name, "John Doe-Mensah");
  const last = s.audit.at(-1);
  assert.equal(last.action, "officeEdit");
  assert.deepEqual(last.detail.city, ["Accra", "Kumasi"]);
  assert.throws(() => applyAction(s, pastor, "officeEdit", { userId: pastor.id, data: { city: "X" } }), /Office/);
});
test("the office sets status, marks fees paid by other means, hides people and deletes registrations", () => {
  let s = setup();
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "B1" });
  assert.equal(s.registrations.at(-1).status, "unclaimed");
  s = applyAction(s, office, "setStatus", { userId: pastor.id, status: "confirmed" });
  assert.equal(s.registrations.find((x) => x.userId === pastor.id).status, "confirmed", "a list row is created under the bishop");
  s = applyAction(s, office, "markPaid", { userId: pastor.id, paid: true, note: "Cash at the office" });
  assert.equal(s.registrations.find((x) => x.userId === pastor.id).payment, "verified");
  assert.equal(s.registrations.find((x) => x.userId === pastor.id).paymentMethod, "manual");
  s = applyAction(s, office, "setVisibility", { userId: pastor.id, hidden: true });
  assert.ok(!publicRoll(s, []).some((p) => p.name === "John Doe"), "hidden people leave the roll");
  s = applyAction(s, office, "setVisibility", { userId: pastor.id, hidden: false });
  s = applyAction(s, office, "setStatus", { userId: pastor.id, status: "unclaimed" });
  assert.equal(s.registrations.find((x) => x.userId === pastor.id).status, "unclaimed");
  s = applyAction(s, office, "setStatus", { userId: bishop.id, status: "pending" });
  assert.equal(s.registrations.find((x) => x.userId === bishop.id).status, "pending");
  s = applyAction(s, office, "deleteRegistration", { userId: pastor.id });
  assert.ok(!s.registrations.some((x) => x.userId === pastor.id));
  assert.ok(s.rosters.every((x) => x.pastorId !== pastor.id), "list rows are unlinked, not lost");
});
test("the office adds people to the roll by hand and edits, restores and moves list rows", () => {
  let s = setup();
  s = applyAction(s, office, "addPerson", { data: { role: "bishop", firstName: "Elder", lastName: "Mensah", gender: "male", organization: "First Love", denomination: "First Love Church", city: "Accra", country: "Ghana" } });
  const added = publicRoll(s, []).find((p) => p.name === "Elder Mensah");
  assert.ok(added, "hand-added bishops appear on the roll at once");
  s = applyAction(s, bishop, "addRoster", { rows: [{ name: "Jon Doe", dob: "01/02/1990" }] });
  const row = s.rosters[0];
  s = applyAction(s, office, "editRoster", { id: row.id, name: "John Doe", dob: "02/02/1990" });
  assert.equal(s.rosters[0].name, "John Doe");
  assert.equal(s.rosters[0].dob, "1990-02-02");
  s = applyAction(s, bishop, "removeRoster", { id: row.id, reason: "Transferred" });
  assert.equal(s.rosters[0].status, "removed");
  s = applyAction(s, office, "restoreRoster", { id: row.id });
  assert.equal(s.rosters[0].status, "active");
  s = applyAction(s, office, "moveRoster", { id: row.id, bishopId: added.bishopKey });
  assert.equal(s.rosters[0].bishopId, s.profiles.find((p) => p.name === "Elder Mensah").id);
});
test("the office corrects, hides, deletes and adds old roster records without touching the source file", () => {
  const references = [
    { id: "B1", role: "bishop", name: "Ama Bishop", title: "Bishop", organization: "First Love", denomination: "FIRST LOVE CHURCH", city: "Accra", country: "Ghana", image: "" },
    { id: "P9", role: "pastor", name: "Kofi Mensa", title: "Pastor", organization: "First Love", denomination: "FIRST LOVE CHURCH", city: "Accra", country: "Ghana", image: "", bishop: "Ama Bishop" },
  ];
  let s = emptyState();
  s = applyAction(s, office, "editReference", { referenceId: "P9", fields: { name: "Kofi Mensah", city: "Tema" } });
  s = applyAction(s, office, "hideReference", { referenceId: "B1", hidden: true });
  s = applyAction(s, office, "addReference", { fields: { role: "pastor", name: "New Person", organization: "First Love", denomination: "FIRST LOVE CHURCH", city: "Accra", country: "Ghana" } });
  const shown = overlayReferences(references, s);
  assert.deepEqual(shown.map((p) => p.name), ["Kofi Mensah", "New Person"]);
  assert.equal(shown[0].city, "Tema");
  s = applyAction(s, office, "deleteReference", { referenceId: "P9" });
  assert.deepEqual(overlayReferences(references, s).map((p) => p.name), ["New Person"]);
  s = applyAction(s, office, "deleteReference", { referenceId: "P9", deleted: false });
  s = applyAction(s, office, "hideReference", { referenceId: "B1", hidden: false });
  assert.equal(overlayReferences(references, s).length, 3);
});
test("office reference corrections persist location and ministry details without exposing private fields", () => {
  const refs = [{ id: "B9", role: "bishop", name: "Ama Bishop", city: "Accra", country: "Ghana", image: "assets/bishop.webp" }];
  let s = applyAction(emptyState(), office, "editReference", { referenceId: "B9", fields: {
    role: "bishop", gender: "female", dob: "1980-02-14", city: "New City", country: "New Country", branch: "Grace Branch",
    phone: "+233201234567", email: "corrected@example.com", yearAppointed: "2004", yearOrdained: "2010", yearConsecrated: "2021",
  } }, undefined, refs);
  const corrected = overlayReferences(refs, s)[0];
  assert.equal(corrected.country, "New Country");
  assert.equal(corrected.branch, "Grace Branch");
  assert.equal(corrected.gender, "female");
  assert.equal(corrected.yearConsecrated, "2021");
  assert.equal(corrected.dob, "1980-02-14");
  assert.equal(corrected.image, "assets/bishop.webp", "editing details preserves the existing portrait");
  assert.equal(visibleState(s, office, refs).directory[0].dob, "1980-02-14");
  for (const fields of [publicOverlay(s).overrides.B9, visibleState(s, pastor, refs).overrides.B9, visibleState(s, pastor, refs).directory[0]]) {
    for (const field of ["dob", "phone", "email"]) assert.equal(fields[field], undefined, `${field} stays office-only`);
  }
  assert.throws(() => applyAction(s, pastor, "editReference", { referenceId: "B9", fields: { city: "Other" } }), /Office/);
  assert.throws(() => applyAction(s, office, "editReference", { referenceId: "B9", fields: { dob: "1980-02-30" } }), /date of birth/);
  assert.throws(() => applyAction(s, office, "editReference", { referenceId: "B9", fields: { yearOrdained: "unknown" } }), /four-digit year/);
});
test("office registration edits retain church and the entered supervising bishop name", () => {
  let s = setup();
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "B1" });
  s = applyAction(s, office, "officeEdit", { userId: pastor.id, data: { country: "New Country", city: "New City", church: "Grace Branch", bishopFirstName: "Correct", bishopLastName: "Bishop" } });
  const r = s.registrations.find((x) => x.userId === pastor.id);
  assert.equal(r.data.country, "New Country");
  assert.equal(r.data.city, "New City");
  assert.equal(r.data.church, "Grace Branch");
  assert.equal(r.data.bishopName, "Correct Bishop");
  assert.equal(r.data.firstName, "John");
  assert.equal(r.data.photo, `${pastor.id}/portrait/image.jpg`);
});
test("saved office contact corrections take precedence over the original server contacts", () => {
  const refs = [{ id: "P9", role: "pastor", name: "Kofi Mensah", city: "Accra", country: "Ghana" }];
  let s = { ...emptyState(), contacts: { P9: { email: "old@example.com", phone: "+233209999999" } } };
  assert.equal(directoryPeople(s, refs)[0].email, "old@example.com");
  s = applyAction(s, office, "editReference", { referenceId: "P9", fields: { email: "new@example.com", phone: "+233208888888" } });
  let p = directoryPeople(s, refs)[0];
  assert.equal(p.email, "new@example.com");
  assert.equal(p.phone, "+233208888888");
  assert.equal(p.recorded.email, "old@example.com");
  s = applyAction(s, office, "editReference", { referenceId: "P9", fields: { email: "", phone: "" } });
  p = directoryPeople(s, refs)[0];
  assert.equal(p.email, "", "clearing a contact does not restore the original value");
  assert.equal(p.phone, "");
});
test("the office edits the organization and denomination lists and the fees, and sign-up follows", () => {
  let s = setup();
  s = applyAction(s, office, "setCatalog", { catalog: { organizations: ["First Love", "New Fellowship"], denominations: { "First Love": ["First Love Church"], "New Fellowship": ["Zion Assembly", "Grace House"] } } });
  assert.deepEqual(catalogOf(s).organizations, ["First Love", "New Fellowship"]);
  const other = { id: "p7", email: "p7@example.com" };
  s = applyAction(s, other, "submit", { ...profile(other, "pastor", "Zion Member"), organization: "New Fellowship", denomination: "Grace House", bishopId: "B1" });
  assert.equal(s.registrations.at(-1).data.denomination, "Grace House");
  assert.throws(() => applyAction(s, other, "update", { organization: "United Denominations" }), /organization|Denomination|locked/i);
  s = applyAction(s, office, "setFees", { bishop: 120, pastor: 60 });
  const p8 = { id: "p8", email: "p8@example.com" };
  s = applyAction(s, p8, "submit", { ...profile(p8, "pastor", "Fee Tester"), organization: "First Love", denomination: "First Love Church", bishopId: "B1" });
  assert.equal(s.registrations.at(-1).amount, 60);
  assert.throws(() => applyAction(s, office, "setCatalog", { catalog: { organizations: [] } }), /at least one/);
});
test("office adds an original-data record with an uploaded photo; the overlay carries it", () => {
  let s = applyAction(emptyState(), office, "addReference", { fields: { role: "bishop", name: "Kwame Added", organization: "First Love", denomination: "First Love Church", country: "Ghana", photo: "office/portrait/k.webp" } });
  const added = s.extraReferences[0];
  assert.equal(added.photo, "office/portrait/k.webp");
  assert.equal(overlayReferences([], s).find((p) => p.id === added.id).photo, "office/portrait/k.webp");
  s = applyAction(s, office, "editReference", { referenceId: added.id, fields: { photo: "office/portrait/k2.webp" } });
  assert.equal(overlayReferences([], s).find((p) => p.id === added.id).photo, "office/portrait/k2.webp");
});
test("a bishop whose linked original record carries their name is approved on submit; others wait", () => {
  const refs = [{ id: "B9", role: "bishop", name: "Ama Bishop", organization: "First Love" }];
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Ama Bishop"), referenceId: "B9" }, undefined, refs);
  assert.equal(s.registrations[0].status, "confirmed", "name matches the linked record");
  assert.equal(s.profiles[0].autoApproved, true);
  assert.equal(s.profiles[0].referenceId, "B9");
  // Same record claimed by a second account: not automatic.
  s = applyAction(s, other, "submit", { ...profile(other, "bishop", "Ama Bishop"), referenceId: "B9" }, undefined, refs);
  assert.equal(s.registrations[1].status, "pending", "a record already linked elsewhere waits for the Archbishop");
  // A different name on the linked record: not automatic.
  let t = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Kofi Other"), referenceId: "B9" }, undefined, refs);
  assert.equal(t.registrations[0].status, "pending");
  // No link at all: not automatic.
  t = applyAction(emptyState(), bishop, "submit", profile(bishop, "bishop", "Ama Bishop"), undefined, refs);
  assert.equal(t.registrations[0].status, "pending");
});
test("members update their own details any time, date of birth too (27 Nov); corrections reach the original record", () => {
  const refs = [{ id: "B1", role: "bishop", name: "Ama Bishop", organization: "First Love", phone: "+233000000000" }];
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Ama Bishop"), referenceId: "B1" }, undefined, refs);
  assert.equal(s.overrides.B1.phone, "+233201234567", "the submitted number lands on the original record");
  assert.equal(s.overrides.B1.name, "Ama Bishop", "the record carries the name they signed up with (22 Nov)");
  s = applyAction(s, bishop, "update", { city: "Kumasi", phone: "+233 24 000 0000", dob: "1950-01-01", referenceId: "B2", photoConfirmed: true }, undefined, refs);
  assert.equal(s.registrations[0].data.referenceId, "B1", "a member cannot point their record at someone else");
  const r = s.registrations[0];
  assert.equal(r.data.city, "Kumasi");
  assert.equal(r.data.dob, "1950-01-01", "members may correct their date of birth (27 Nov)");
  assert.equal(s.overrides.B1.city, "Kumasi");
  assert.equal(s.overrides.B1.phone, "+233240000000");
  assert.deepEqual(Object.keys(s.audit.at(-1).detail).sort(), ["city", "dob", "phone"]);
  // Office, 19 Dec: members change their own name (a new surname after marriage); the link stays.
  s = applyAction(s, bishop, "update", { firstName: "Ama", lastName: "Mensah", photoConfirmed: true }, undefined, refs);
  assert.equal(s.registrations[0].data.name, "Ama Mensah");
  assert.equal(s.registrations[0].data.referenceId, "B1");
  assert.equal(s.overrides.B1.name, "Ama Mensah", "the record shows the new name");
  assert.throws(() => applyAction(s, bishop, "update", { firstName: "Ama", lastName: " ", photoConfirmed: true }, undefined, refs), /last name/);
});
test("19 Dec: a bishop who changes his name keeps his pastors", () => {
  const refs = [{ id: "B1", role: "bishop", name: "Ama Bishop", organization: "First Love" }, { id: "P1", role: "pastor", name: "Kojo Pastor", organization: "First Love", bishop: "Ama Bishop" }];
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Ama Bishop"), referenceId: "B1" }, undefined, refs);
  s = applyAction(s, bishop, "update", { firstName: "Ama", lastName: "Mensah", photoConfirmed: true }, undefined, refs);
  assert.equal(overlayReferences(refs, s).find((p) => p.id === "P1").bishop, "Ama Mensah");
  assert.equal(s.registrations[0].renameFrom, undefined);
});
test("a pastor who picks a different bishop is re-matched under the new one", () => {
  let s = setup();
  s = applyAction(s, other, "submit", profile(other, "bishop", "Kofi Other"));
  s = applyAction(s, office, "approveBishop", { userId: other.id });
  s = applyAction(s, bishop, "addRoster", { rows: [{ name: "John Doe", dob: "01/02/1990" }] });
  s.rosters.forEach((r) => { r.createdAt = '2000-01-01T00:00:00.000Z'; }); // the list was made before the pastor registered
  s = applyAction(s, pastor, "submit", profile(pastor));
  s = applyAction(s, bishop, "claim", { userId: pastor.id });
  assert.equal(s.registrations.at(-1).status, "confirmed", "confirmed by the first bishop");
  s = applyAction(s, pastor, "update", { bishopId: other.id, photoConfirmed: true });
  const r = s.registrations.find((x) => x.userId === pastor.id);
  assert.equal(r.data.bishopId, other.id);
  assert.equal(r.status, "unclaimed", "no list row under the new bishop yet");
  assert.equal(s.rosters[0].pastorId, null, "the old row is released");
});
test("broadcast audiences: everyone, bishops, pastors or chosen people; placeholders skipped", () => {
  let s = setup();
  s = applyAction(s, pastor, "submit", profile(pastor));
  s = applyAction(s, office, "addPerson", { data: { role: "pastor", firstName: "Hand", lastName: "Added", gender: "male", organization: "First Love", denomination: "First Love Church", country: "Ghana", city: "Accra" } });
  assert.deepEqual(broadcastRecipients(s, "all").map((p) => p.email).sort(), ["bishop@example.com", "john@example.com"]);
  assert.deepEqual(broadcastRecipients(s, "bishops").map((p) => p.email), ["bishop@example.com"]);
  assert.deepEqual(broadcastRecipients(s, "pastors").map((p) => p.email), ["john@example.com"]);
  assert.deepEqual(broadcastRecipients(s, "selected", [pastor.id]).map((p) => p.email), ["john@example.com"]);
  const refs = [{ id: "B1", role: "bishop", name: "Ama Bishop", email: "bishop@example.com" }, { id: "B2", role: "bishop", name: "Old Bishop", email: "old@example.com" }, { id: "P1", role: "pastor", name: "Old Pastor", email: "oldp@example.com" }, { id: "P2", role: "pastor", name: "No Email", email: "" }];
  assert.deepEqual(broadcastRecipients(s, "original-bishops", [], refs).map((p) => p.email).sort(), ["bishop@example.com", "old@example.com"]);
  assert.deepEqual(broadcastRecipients(s, "original-pastors", [], refs).map((p) => p.email), ["oldp@example.com"]);
  assert.deepEqual(broadcastRecipients(s, "selected", [pastor.id, "P1"], refs).map((p) => p.email), ["john@example.com", "oldp@example.com"]);
  assert.equal(broadcastRecipients(s, "original-all", [], refs).length, 3, "one email per address");
  assert.throws(() => applyAction(s, bishop, "broadcast", { subject: "x" }), /Office/);
  s = applyAction(s, office, "broadcast", { subject: "Convention dates", audience: "bishops", recipients: 1 });
  assert.deepEqual(s.audit.at(-1).detail, { subject: "Convention dates", audience: "bishops", recipients: 1 });
  s = applyAction(s, office, "broadcast", { subject: "Big send", audience: "original-all", recipients: 4400, failed: 12 });
  assert.deepEqual(s.audit.at(-1).detail, { subject: "Big send", audience: "original-all", recipients: 4400, failed: 12 });
});
test("paused sign-up blocks new registrations but not existing members", () => {
  let s = setup();
  s = applyAction(s, office, "setSignup", { closed: true, notice: "Registration for 2027 has closed." });
  assert.throws(() => applyAction(s, pastor, "save", profile(pastor)), /has closed/);
  assert.throws(() => applyAction(s, pastor, "submit", profile(pastor)), /has closed/);
  s = applyAction(s, bishop, "update", { city: "Tema", photoConfirmed: true });
  assert.equal(s.registrations[0].data.city, "Tema", "a submitted member still edits");
  assert.throws(() => applyAction(s, bishop, "setSignup", { closed: false }), /Office/);
  s = applyAction(s, office, "setSignup", { closed: false });
  s = applyAction(s, pastor, "submit", profile(pastor));
  assert.equal(s.registrations.at(-1).data.name, "John Doe");
});
test("groups: a person's group comes from their record or their denomination; the office can regroup", () => {
  const cat = catalogOf(emptyState());
  assert.equal(groupOf(cat, { organization: "United Denominations", denomination: "Makarios Church" }), "UD Ghana");
  assert.equal(groupOf(cat, { group: "UD Asia", denomination: "Makarios Church" }), "UD Asia", "a group on the record wins");
  assert.equal(groupOf(cat, { organization: "United Denominations", denomination: "Unknown Chapel" }), "");
  let s = applyAction(emptyState(), office, "setCatalog", { catalog: { ...cat, groups: { ...cat.groups, "UD Asia": { organization: "United Denominations", denominations: ["Unknown Chapel"] } } } });
  assert.equal(groupOf(catalogOf(s), { organization: "United Denominations", denomination: "Unknown Chapel" }), "UD Asia");
  assert.throws(() => applyAction(s, office, "setCatalog", { catalog: { ...cat, groups: { Loose: { organization: "Nowhere", denominations: [] } } } }), /must belong/);
});
test("the appointments door pauses separately from the general sign-up", () => {
  let s = setup();
  s = applyAction(s, office, "setSignup", { scope: "general", closed: true, notice: "Yearly registration has closed." });
  assert.throws(() => applyAction(s, pastor, "submit", profile(pastor)), /has closed/);
  s = applyAction(s, pastor, "submit", { ...profile(pastor), entrance: "appointments" });
  assert.equal(s.registrations.at(-1).entrance, "appointments", "the appointments door stays open and is recorded");
  s = applyAction(s, office, "setSignup", { scope: "appointments", closed: true, notice: "No appointments right now." });
  const p9 = { id: "p9", email: "p9@example.com" };
  assert.throws(() => applyAction(s, p9, "submit", { ...profile(p9, "pastor", "New Appointee"), entrance: "appointments" }), /No appointments/);
  assert.equal(signupOf(s).closed, true); assert.equal(signupOf(s).appointments.closed, true);
});
test("a denomination removed from the lists leaves its people as No denomination", () => {
  const cat = catalogOf(emptyState());
  assert.equal(denominationListed(cat, { organization: "First Love", denomination: "First Love Church" }), true);
  assert.equal(denominationListed(cat, { organization: "United Denominations", denomination: "THE MAKARIOS CHURCH" }), true, "case and a leading The do not matter");
  assert.equal(denominationListed(cat, { organization: "First Love", denomination: "Gone Chapel" }), false);
  assert.equal(denominationListed(cat, { organization: "First Love", denomination: "" }), false);
  assert.equal(denominationListed(cat, { organization: "FLOW", denomination: "FLOW" }), true, "an organization without a list has nothing to check");
  assert.equal(denominationListed(cat, { organization: "United Denominations", denomination: "Eschatos" }), true, "a group name counts as a denomination");
  assert.equal(groupOf(cat, { organization: "United Denominations", denomination: "Eschatos" }), "Eschatos");
  assert.deepEqual(cat.groups.Eschatos.denominations, ["Eschatos"], "Eschatos is its own denomination; people keep their own countries");
  const saved = catalogOf({ catalog: { ...cat, groups: { ...cat.groups, Eschatos: { organization: "United Denominations", denominations: ["Eschatos", "Revelation Church Of Asia"] } } } });
  assert.deepEqual(saved.groups.Eschatos.denominations, ["Eschatos", "Revelation Church Of Asia"], "the office's saved card is returned exactly as saved");
  const trimmed = { ...cat, denominations: { ...cat.denominations, "First Love": cat.denominations["First Love"].filter((d) => d !== "Go Ye Church") } };
  assert.equal(denominationListed(trimmed, { organization: "First Love", denomination: "Go Ye Church" }), false);
});
test("denomination logos: defaults from the old records, office uploads saved with the lists", () => {
  const cat = catalogOf(emptyState());
  assert.ok(logoFor(cat, "First Love Church").startsWith("assets/"), "the old artwork is the default");
  assert.equal(logoFor(cat, "No Such Chapel"), "");
  const s = applyAction(emptyState(), office, "setCatalog", { catalog: { ...cat, logos: { ...cat.logos, "No Such Chapel": "office/logo/x.webp" } } });
  assert.equal(logoFor(catalogOf(s), "no such chapel"), "office/logo/x.webp");
});
test("the attire check verdict travels with the photo and is cleared when the office replaces it", () => {
  let s = setup();
  s = applyAction(s, pastor, "submit", { ...profile(pastor), photoCheck: { verdict: "colour", note: "We could not see a dark jacket." } });
  let r = s.registrations.find((x) => x.userId === pastor.id);
  assert.deepEqual(r.data.photoCheck, { verdict: "colour", note: "We could not see a dark jacket." });
  s = applyAction(s, office, "officeEdit", { userId: pastor.id, data: { photo: "office/portrait/new.webp" } });
  r = s.registrations.find((x) => x.userId === pastor.id);
  assert.equal(r.data.photoCheck, null, "a replaced photo has no stale verdict");
  const t = validateProfile({ ...profile(pastor), photoCheck: { verdict: "nonsense" } }, pastor.email);
  assert.equal(t.photoCheck, null, "unknown verdicts are dropped");
});
test("a date of birth that gives an age under sixteen is rejected", () => {
  const young = new Date(Date.now() - 10 * 365.25 * 86400000).toISOString().slice(0, 10);
  assert.throws(() => validateProfile({ ...profile(pastor), dob: young }, pastor.email), /under 16/);
  assert.equal(validateProfile({ ...profile(pastor), dob: "1990-02-01" }, pastor.email).dob, "1990-02-01");
});
test("members link only to their own original record; strangers' records stay untouched", () => {
  const refs = [{ id: "B1", role: "bishop", name: "Ama Bishop" }, { id: "B2", role: "bishop", name: "Someone Else" }, { id: "P1", role: "pastor", name: "John Doe" }];
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Ama Bishop"), referenceId: "B2" }, undefined, refs);
  assert.equal(s.registrations[0].data.referenceId, "", "a record with a different name is not linked");
  assert.equal(s.overrides.B2, undefined, "and nothing is written onto it");
  s = applyAction(emptyState(), pastor, "submit", { ...profile(pastor), referenceId: "B1" }, undefined, refs);
  assert.equal(s.registrations[0].data.referenceId, "", "a record of another role is not linked");
});
test("bishop powers wait for approval: no claiming and no pastor visibility while pending", () => {
  let s = applyAction(emptyState(), bishop, "submit", profile(bishop, "bishop", "Ama Bishop"));
  s = applyAction(s, pastor, "submit", { ...profile(pastor), bishopId: "b1" });
  const seen = visibleState(s, bishop, [], []);
  assert.equal(seen.registrations.filter((r) => r.data.role === "pastor").length, 0, "a pending bishop sees no pastors");
  assert.throws(() => applyAction(s, bishop, "claim", { userId: pastor.id }), /must be approved/);
  assert.ok(registeredBishops(s).every((b) => b.approved === false), "the sign-up list marks them unapproved");
});
test("a confirmed member who replaces their photo is flagged for the office", () => {
  let s = setup();
  s = applyAction(s, bishop, "update", { photo: "b1/portrait/new.webp", photoConfirmed: true });
  assert.ok(s.registrations[0].photoChangedAt, "photo change after approval is recorded");
});

test("public directory: photos only for people on this year's roll", () => {
  const refs = [
    { id: "B1", role: "bishop", name: "Paid Bishop", image: "assets/bishops/b1.webp" },
    { id: "B2", role: "bishop", name: "Unpaid Bishop", image: "assets/bishops/b2.webp" },
  ];
  const roll = [
    { id: "u:1", role: "bishop", name: "Paid Bishop", referenceId: "B1", photo: "media/p1.jpg", image: "" },
    { id: "u:2", role: "bishop", name: "New Bishop", referenceId: "", photo: "media/p2.jpg", image: "" },
  ];
  const list = withStanding(refs, roll);
  assert.deepEqual(list.map((p) => [p.name, p.standing, p.photo || p.image]), [
    ["Paid Bishop", true, "media/p1.jpg"],
    ["Unpaid Bishop", false, ""],
    ["New Bishop", true, "media/p2.jpg"],
  ]);
  assert.equal(withStanding(refs, []).filter((p) => p.standing).length, 0, "nobody on the roll: everyone dark");
});

test("members may correct their gender and date of birth after submission (27 Nov); the name stays", () => {
  let s = setup();
  s = applyAction(s, pastor, "submit", { ...profile(pastor), gender: "female" });
  s = applyAction(s, pastor, "update", { gender: "male", dob: "1985-05-05", city: "Kumasi", photoConfirmed: true });
  const r = s.registrations.find((x) => x.userId === pastor.id);
  assert.equal(r.data.gender, "male");
  assert.equal(r.data.dob, "1985-05-05");
  assert.equal(r.data.city, "Kumasi");
  assert.throws(() => applyAction(s, pastor, "update", { dob: "2020-01-01", photoConfirmed: true }), /under 16/, "a date of birth is still checked");
});

test("public roll helpers: surname order, supplied locations, capitals for denomination display", () => {
  assert.deepEqual(splitName("Nii Nortey Quist Therson"), { given: "Nii Nortey Quist", surname: "Therson" });
  assert.deepEqual(splitName("Adelaide Heward-Mills"), { given: "Adelaide", surname: "Heward-Mills" });
  assert.deepEqual([{ name: "Zed Abena" }, { name: "Ann Zulu" }, { name: "Bob Abena" }].sort(bySurname).map((p) => p.name), ["Bob Abena", "Zed Abena", "Ann Zulu"]);
  assert.equal(placeOf({ city: "", country: "Ghana" }), "Ghana");
  assert.equal(placeOf({ city: "Esiama", country: "Ghana" }), "Esiama, Ghana");
  assert.equal(placeOf({ city: "", country: "Cote D'ivoire (ivory Coast)" }), "Cote D'ivoire (ivory Coast)");
  assert.equal(placeOf({ city: "", country: "" }), "");
  assert.equal(caps("First Love Church"), "FIRST LOVE CHURCH");
});
test('an omitted middle name suggests the current pastor without claiming or altering the record', () => {
 const people=[{id:'joshua',role:'pastor',name:'Joshua Korsi Gbafa'},{id:'other',role:'pastor',name:'Joshua Kwame Gbafa'},{id:'bishop',role:'bishop',name:'Joshua Gbafa'}],before=structuredClone(people);
 const matches=referenceMatches(referenceIndex(people),{name:'Joshua Gbafa'});
 assert.deepEqual(matches.map(m=>m.reference.id),['joshua','other']);
 assert.deepEqual(people,before);
 const exact=referenceMatches(referenceIndex(people),{name:'Joshua Korsi Gbafa'});
 assert.deepEqual(exact.map(m=>m.reference.id),['joshua']);
 assert.deepEqual(referenceMatches(referenceIndex(people),{name:'Someone Else'}),[]);
});

test("a fee saved at the old $100 / $25 gives way to the $20 pastor default (office, 16 Nov 2026)", () => {
  assert.deepEqual(feesOf({ fees: { bishop: 100, pastor: 25 } }), AMOUNTS);
  assert.equal(AMOUNTS.pastor, 20);
  assert.deepEqual(feesOf({ fees: { bishop: 120, pastor: 30 } }), { bishop: 120, pastor: 30 });
});

test("a receipt waits for the office before good standing; Paystack is confirmed at once (19 Nov)", () => {
  const references = [{ id: "B1", role: "bishop", name: "Ama Bishop", title: "Bishop", organization: "First Love", denomination: "First Love Church", city: "Accra", country: "Ghana", image: "" }];
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Ama Bishop"), referenceId: "B1" }, undefined, references);
  if (s.registrations[0].status !== "confirmed") s = applyAction(s, office, "approveBishop", { userId: bishop.id, referenceId: "B1" });
  const r = s.registrations[0];
  assert.equal(r.status, "confirmed");
  r.payment = "pending"; r.proof = "x/receipt/1.webp";
  assert.equal(inGoodStanding(r), false, "a receipt alone is not good standing");
  assert.equal(publicRoll(s, references).length, 0, "not on the roll while the office checks the receipt");
  s = applyAction(s, office, "reviewPayment", { userId: bishop.id, result: "verified" });
  assert.equal(publicRoll(s, references).length, 1, "on the roll once the office confirms the receipt");
  const paystack = { status: "confirmed", payment: "verified", paymentMethod: "paystack" };
  assert.equal(inGoodStanding(paystack), true, "Paystack payments are confirmed straight away");
  assert.equal(inGoodStanding({ status: "confirmed", payment: "rejected" }), false, "a rejected receipt is not good standing");
});

test("the bishop's deadline is one week (26 Nov, and again from 2 Dec): a reminder after four days, removal after seven", async () => {
  const { claimDeadlines, claimDeadline, claimDaysLeft } = await import("../../src/registration/model.mjs");
  const day = 86400000, start = Date.parse("2026-11-01T10:00:00.000Z");
  const waiting = { userId: "p", year: 2027, status: "unclaimed", submittedAt: new Date(start).toISOString(), data: { role: "pastor" } };
  const s = { ...emptyState(), year: 2027, registrations: [waiting, { ...waiting, userId: "q", status: "confirmed" }] };
  assert.equal(claimDeadline(waiting), "2026-11-08T10:00:00.000Z");
  assert.equal(claimDaysLeft(waiting, start + 2 * day), 5);
  assert.deepEqual(claimDeadlines(s, start + 3 * day), { remind: [], expire: [] }, "nothing in the first three days");
  assert.deepEqual(claimDeadlines(s, start + 4 * day).remind.map(r => r.userId), ["p"], "reminded after four days; confirmed pastors are left alone");
  assert.deepEqual(claimDeadlines({ ...s, registrations: [{ ...waiting, claimReminderAt: "x" }] }, start + 5 * day).remind, [], "reminded once");
  const late = claimDeadlines(s, start + 7 * day);
  assert.deepEqual([late.remind.length, late.expire.map(r => r.userId)], [0, ["p"]], "removed when the week passes");
});

test("pastors already waiting when the deadline starts get a fresh two weeks (19 Nov)", async () => {
  const { claimDeadline, claimDeadlines, syncRoll } = await import("../../src/registration/model.mjs");
  const old = { userId: "p", year: 2027, status: "unclaimed", submittedAt: "2026-10-01T00:00:00.000Z", data: { role: "pastor" } };
  const s = { ...emptyState(), year: 2027, registrations: [old, { ...old, userId: "q", status: "confirmed" }] };
  const next = syncRoll(s, [], "fresh-deadline-test");
  const waiting = next.registrations.find(r => r.userId === "p");
  assert.ok(waiting.claimWaitFrom, "the waiting pastor gets a fresh start");
  assert.equal(next.registrations.find(r => r.userId === "q").claimWaitFrom, undefined, "confirmed pastors are untouched");
  assert.ok(Date.parse(claimDeadline(waiting)) > Date.now() + 6 * 86400000, "a week from now, not from October");
  assert.deepEqual(claimDeadlines(next).expire, [], "nobody already waiting is removed on day one");
  assert.equal(syncRoll(next, [], "fresh-deadline-test"), null, "runs once");
});

test("Joshua Gbafa's registration is linked to his listed record, once (19 Nov)", async () => {
  const { syncRoll } = await import("../../src/registration/model.mjs");
  const uid = "6aa10206-ca20-4fae-a4ed-38504c43a70c";
  const refs = [{ id: "S7f891fda", role: "pastor", name: "Joshua Korsi Gbafa", title: "Pastor", organization: "FLOW", denomination: "FLOW", image: "assets/portraits/S7f891fda-c56525b1.webp" }];
  const s = { ...emptyState(), year: 2027, profiles: [{ id: uid, role: "pastor", name: "Joshua Gbafa" }], registrations: [{ userId: uid, year: 2027, status: "confirmed", payment: "verified", manual: true, data: { role: "pastor", name: "Joshua Gbafa", organization: "FLOW", denomination: "FLOW", city: "Online", country: "Ghana", photo: `${uid}/portrait/x.webp` } }] };
  const next = syncRoll(s, refs, "link-test");
  assert.equal(next.registrations[0].data.referenceId, "S7f891fda");
  assert.equal(next.profiles[0].referenceId, "S7f891fda");
  assert.equal(s.registrations[0].data.referenceId, undefined, "the earlier state is untouched");
  const roll = publicRoll(next, refs);
  assert.equal(roll.length, 1);
  assert.equal(roll[0].referenceId, "S7f891fda", "one card, on his listed record");
  assert.equal(roll[0].image, "assets/portraits/S7f891fda-c56525b1.webp", "with the photo we have");
});

test("a likely listed record is found for someone who registered as new (19 Nov)", async () => {
  const { likelyRecords, applyAction: act } = await import("../../src/registration/model.mjs");
  const refs = [
    { id: "S7", role: "pastor", name: "Joshua Korsi Gbafa", organization: "FLOW", bishop: "Nina Masuku", image: "x.webp" },
    { id: "S8", role: "pastor", name: "Joshua Mensah", organization: "FLOW", bishop: "Nina Masuku" },
    { id: "S9", role: "pastor", name: "Joshua Gbafa", organization: "First Love", bishop: "Nina Masuku" },
    { id: "S10", role: "pastor", name: "Walter Wolle", organization: "FLOW", bishop: "Brian Masuku" },
  ];
  const r = { userId: "u", year: 2027, status: "confirmed", data: { role: "pastor", name: "Joshua Gbafa", organization: "FLOW", bishopName: "Nina Masuku" } };
  const s = { ...emptyState(), year: 2027, registrations: [r], profiles: [{ id: "u", role: "pastor" }] };
  assert.deepEqual(likelyRecords(s, refs, r).map(p => p.id), ["S7"], "middle name ignored; other surnames and other organizations left out");
  const w = { ...r, data: { ...r.data, name: "Walter Woelle", bishopName: "Nina Masuku" } };
  assert.deepEqual(likelyRecords(s, refs, w).map(p => p.id), [], "a different bishop is not the same person");
  assert.deepEqual(likelyRecords({ ...s, registrations: [r, { userId: "other", year: 2027, data: { referenceId: "S7" } }] }, refs, r), [], "a record someone else registered on is not offered");
  const linked = act(s, { id: "office", office: true }, "linkRecord", { userId: "u", referenceId: "S7" }, undefined, refs);
  assert.equal(linked.registrations[0].data.referenceId, "S7");
  assert.equal(linked.profiles[0].referenceId, "S7");
  const kept = act({ ...s, registrations: [{ ...r, possibleRecord: "S7" }] }, { id: "office", office: true }, "notSamePerson", { userId: "u", referenceId: "S7" }, undefined, refs);
  assert.equal(kept.registrations[0].possibleRecord, "");
  assert.deepEqual(kept.registrations[0].notSameAs, ["S7"]);
  assert.throws(() => act(s, { id: "u" }, "linkRecord", { userId: "u", referenceId: "S7" }, undefined, refs), /Office/);
});

test("an unrelated office action never takes a confirmed pastor off the roll (19 Nov)", async () => {
  const { applyAction: act, publicRoll: roll } = await import("../../src/registration/model.mjs");
  const refs = [{ id: "B334", role: "bishop", name: "Nina Masuku", title: "Mother", organization: "FLOW", image: "x" }];
  const s = { ...emptyState(), year: 2027, profiles: [{ id: "nina", role: "bishop", referenceId: "B334", name: "Nina Masuku", bishopApproved: true }, { id: "w", role: "pastor", name: "Walter Woelle" }],
    registrations: [{ userId: "nina", year: 2027, status: "confirmed", payment: "verified", data: { role: "bishop", name: "Nina Masuku", referenceId: "B334", organization: "FLOW" } },
      { userId: "w", year: 2027, status: "confirmed", payment: "verified", autoPhoto: "w/portrait/edit.webp", data: { role: "pastor", name: "Walter Woelle", organization: "FLOW", gender: "male", bishopId: "B334", bishopName: "Nina Masuku", photo: "w/portrait/up.webp" } }] };
  const t = act(s, { id: "office", office: true }, "choosePhoto", { userId: "w", source: "upload" }, undefined, refs);
  assert.equal(t.registrations[1].status, "confirmed", "still confirmed");
  assert.deepEqual(roll(t, refs).map(r => [r.name, r.photo]), [["Nina Masuku", ""], ["Walter Woelle", "w/portrait/up.webp"]], "still on the roll, now with the photo from before");
  const off = act(s, { id: "office", office: true }, "setStatus", { userId: "w", status: "unclaimed" }, undefined, refs);
  assert.equal(off.registrations[1].status, "unclaimed", "the office can still un-confirm on purpose");
});

test("the office can go back to the edited photo, or ask for a fresh edit (19 Nov)", async () => {
  const { applyAction: act, publicRoll: roll, syncRoll } = await import("../../src/registration/model.mjs");
  const refs = [{ id: "B334", role: "bishop", name: "Nina Masuku", title: "Mother", organization: "FLOW", image: "x" }];
  const w = "903239e8-aa44-455f-8c15-360c1c0a69ec";
  const s = { ...emptyState(), year: 2027, profiles: [{ id: "nina", role: "bishop", referenceId: "B334", name: "Nina Masuku", bishopApproved: true }, { id: w, role: "pastor", name: "Walter Woelle" }],
    registrations: [{ userId: "nina", year: 2027, status: "confirmed", payment: "verified", data: { role: "bishop", name: "Nina Masuku", referenceId: "B334", organization: "FLOW" } },
      { userId: w, year: 2027, status: "confirmed", payment: "verified", autoPhoto: "w/edit.webp", autoPhotoSource: "w/up.webp", displayPhoto: "upload", photoByOffice: true, data: { role: "pastor", name: "Walter Woelle", organization: "FLOW", gender: "male", bishopId: "B334", photo: "w/up.webp" } }] };
  const photoOf = (x) => roll(x, refs).find(r => r.name === "Walter Woelle").photo;
  assert.equal(photoOf(s), "w/up.webp", "the office chose the photo from before");
  const back = act(s, { id: "office", office: true }, "choosePhoto", { userId: w, source: "edited" }, undefined, refs);
  assert.equal(photoOf(back), "w/edit.webp", "Use the edited photo");
  const again = act(back, { id: "office", office: true }, "choosePhoto", { userId: w, source: "again" }, undefined, refs);
  assert.equal(again.registrations[1].autoPhoto, "", "Edit again clears the old edit so a fresh one is made");
  assert.equal(photoOf(syncRoll(s, refs, "walter-photo")), "w/edit.webp", "Walter's edited photo is shown again on the live site");
});

test("someone not on our list: their bishop shows, they are on the bishop's list and on the Order of Pastors (19 Nov)", async () => {
  const { applyAction: act, publicRoll: roll } = await import("../../src/registration/model.mjs");
  const { liveRoll } = await import("../../src/registration/live-patch.mjs");
  const { pastorEntries } = await import("../../src/registration/public-entries.mjs");
  const refs = [{ id: "B334", role: "bishop", name: "Nina Masuku", title: "Mother", organization: "FLOW", image: "x" }];
  const s = { ...emptyState(), year: 2027, profiles: [{ id: "nina", role: "bishop", referenceId: "B334", name: "Nina Masuku", bishopApproved: true }, { id: "w", role: "pastor", name: "Walter Woelle" }],
    registrations: [{ userId: "nina", year: 2027, status: "confirmed", payment: "verified", data: { role: "bishop", name: "Nina Masuku", referenceId: "B334", organization: "FLOW" } },
      { userId: "w", year: 2027, status: "confirmed", payment: "verified", data: { role: "pastor", name: "Walter Woelle", organization: "FLOW", denomination: "FLOW", gender: "male", bishopId: "B334", bishopName: "Nina Masuku", photo: "w/up.webp" } }], rosters: [] };
  const after = act(s, { id: "office", office: true }, "choosePhoto", { userId: "w", source: "upload" }, undefined, refs);
  assert.ok(after.rosters.some(x => x.pastorId === "w" && x.bishopId === "nina" && x.status === "active"), "his line on Mother Nina's list is put back");
  const entry = roll(after, refs).find(r => r.name === "Walter Woelle");
  assert.equal(entry.bishop, "Nina Masuku", "his bishop shows on his public profile");
  const people = pastorEntries(liveRoll(refs, { roll: roll(after, refs) }).people);
  assert.ok(people.some(p => p.name === "Walter Woelle" && p.details.some(d => d.label === "Overseeing Bishop" && d.value === "Mother Nina Masuku")), "on the Order of Pastors, under Mother Nina");
});

test("lay presidents are on the Order of Pastors, never among the bishops (19 Nov)", async () => {
  const { pastorEntries } = await import("../../src/registration/public-entries.mjs");
  const { PUBLIC_PASTORS } = await import("../../src/registration/pastors-public.mjs");
  const { patchBishop } = await import("../../src/registration/live-patch.mjs");
  const lay = { id: "P1062", role: "bishop", name: "Ebenezer Johnson", title: "Lay President", denomination: "Living Waters International" };
  assert.ok(pastorEntries([lay]).some(p => p.name === "Ebenezer Johnson"));
  assert.ok(["Ebenezer Johnson", "Justice Hagan", "Kobina Quansah"].every(n => PUBLIC_PASTORS.some(p => p.name === n)), "all three on the published Order of Pastors");
  const live = { byId: new Map([["P1062", lay]]), baseById: new Map([["P1062", lay]]), overrides: {} };
  assert.equal(patchBishop({ rosterId: "P1062", name: "Ebenezer Johnson" }, live), null, "never a card on the Order of Bishops");
});

test("the three bishops on the Order of Bishops are bishops in the records too (19 Nov)", async () => {
  const { syncRoll, overlayReferences: overlay } = await import("../../src/registration/model.mjs");
  const refs = JSON.parse((await import("node:fs")).readFileSync("src/registration/reference-people.json", "utf8"));
  const next = syncRoll({ ...emptyState(), year: 2027 }, refs, "three-bishops");
  const people = [...overlay(refs, next), ...(next.extraReferences || [])];
  for (const n of ["Allan Opiyo", "Heywood Osei Bonsu", "Stanley Osei-Bonsu"]) assert.equal(people.find(p => p.name === n)?.role, "bishop", n);
  assert.equal(people.filter(p => p.role === "bishop" && p.title !== "Lay President" && !["B194"].includes(p.id)).length >= 292, true);
});

test("a confirmed pastor missing from their bishop's list is put back on it when the site updates (19 Nov)", async () => {
  const { syncRoll } = await import("../../src/registration/model.mjs");
  const refs = [{ id: "B334", role: "bishop", name: "Nina Masuku", title: "Mother", organization: "FLOW", image: "x" }];
  const s = { ...emptyState(), year: 2027, profiles: [{ id: "nina", role: "bishop", referenceId: "B334", name: "Nina Masuku", bishopApproved: true }, { id: "w", role: "pastor", name: "Walter Woelle" }],
    registrations: [{ userId: "nina", year: 2027, status: "confirmed", payment: "verified", data: { role: "bishop", name: "Nina Masuku", referenceId: "B334", organization: "FLOW" } },
      { userId: "w", year: 2027, status: "confirmed", payment: "verified", data: { role: "pastor", name: "Walter Woelle", organization: "FLOW", bishopId: "B334" } }], rosters: [] };
  const next = syncRoll(s, refs, "heal");
  assert.ok(next.rosters.some(x => x.pastorId === "w" && x.bishopId === "nina" && x.status === "active"), "Walter is on Mother Nina's list");
  assert.equal(s.rosters.length, 0, "the earlier state is untouched, so the new line is saved");
});

test("the public registers live only under /licensingauthority/ (19 Nov): the old addresses are gone", async () => {
  const { existsSync } = await import("node:fs");
  assert.ok(existsSync("src/app/(portal)/licensingauthority/registerofbishopsingoodstanding/page.jsx"));
  assert.ok(existsSync("src/app/(portal)/licensingauthority/registerofpastorsingoodstanding/page.jsx"));
  for (const old of ["registerofbishopsingoodstanding", "registerofpastorsingoodstanding", "bishops"]) assert.ok(!existsSync(`src/app/(portal)/${old}/page.jsx`), old);
});

test("TEST accounts (21 Nov): only the test emails skip payment and get 30 minutes for their bishop", async () => {
  const { claimDeadlines, claimDeadline, visibleState } = await import("../../src/registration/model.mjs");
  const tester = { id: "t1", email: "test.pastor@example.com" }, real = { id: "r1", email: "real.pastor@example.com" };
  let s = applyAction(emptyState(), office, "setTestEmails", { emails: "Test.Pastor@example.com\nsecond@example.com" });
  assert.deepEqual(s.testEmails, ["test.pastor@example.com", "second@example.com"]);
  assert.throws(() => applyAction(s, office, "setTestEmails", { emails: "not-an-email" }));
  assert.throws(() => applyAction(s, tester, "setTestEmails", { emails: "" }), "only the office sets test emails");
  s = applyAction(s, tester, "submit", profile(tester, "pastor", "Test Pastor"));
  s = applyAction(s, real, "submit", profile(real, "pastor", "Real Pastor"));
  const t = s.registrations.find(r => r.userId === "t1"), r = s.registrations.find(r => r.userId === "r1");
  assert.equal(t.testAccount, true); assert.equal(t.payment, "waived", "a test account skips payment");
  assert.equal(r.testAccount, undefined); assert.equal(r.payment, "unpaid", "everyone else still pays");
  const start = Date.parse(t.submittedAt);
  assert.equal(Date.parse(claimDeadline(t)) - start, 30 * 60000, "a test account's bishop has 30 minutes");
  assert.equal(Date.parse(claimDeadline(r)) - Date.parse(r.submittedAt), 7 * 86400000, "everyone else has one week");
  const at = (min) => claimDeadlines(s, start + min * 60000);
  assert.deepEqual(at(10).remind, []);
  assert.deepEqual(at(16).remind.map(x => x.userId), ["t1"], "a reminder after 15 minutes");
  assert.deepEqual(at(31).expire.map(x => x.userId), ["t1"], "removed after 30 minutes; the real pastor is untouched");
  assert.equal(visibleState(s, tester, []).testAccount, true);
  assert.deepEqual(visibleState(s, tester, []).testEmails, [], "members never see the list");
  assert.equal(visibleState(s, real, []).testAccount, false);
});

test("26 Nov: pastors already waiting keep whichever comes first, their old two-week deadline or a week from today", async () => {
  const { claimDeadline, claimDeadlines, syncRoll } = await import("../../src/registration/model.mjs");
  const day = 86400000, now = Date.now();
  const mk = (userId, daysAgo) => ({ userId, year: 2027, status: "unclaimed", submittedAt: new Date(now - daysAgo * day).toISOString(), claimWaitFrom: new Date(now - daysAgo * day).toISOString(), data: { role: "pastor" } });
  const s = { ...emptyState(), year: 2027, officeFixes: ["claim-deadline-fresh-start-2026-11-19", "eighth-to-ninth-2026-12-07"], registrations: [mk("a", 10), mk("b", 2)] };
  const next = syncRoll(s, [], "one-week-test");
  const left = (id) => (Date.parse(claimDeadline(next.registrations.find(r => r.userId === id))) - now) / day;
  assert.ok(Math.abs(left("a") - 4) < 0.01, "10 days in: their old deadline (4 days left) stands");
  assert.ok(Math.abs(left("b") - 7) < 0.01, "2 days in: a week from today (their old deadline was later)");
  assert.deepEqual(claimDeadlines(next).expire, [], "nobody is removed at once");
});
test("19 Dec: a pastor on our records who signs up as a Reverend is still found and linked", () => {
  const refs = [{ id: "P9", role: "pastor", title: "Pastor", name: "Kojo Mensah", organization: "First Love" }];
  assert.deepEqual(referenceMatches(referenceIndex(refs), { name: "Kojo Mensah" }, "pastor").map((m) => m.reference.id), ["P9"]);
  const s = applyAction(emptyState(), pastor, "submit", { ...profile(pastor, "pastor", "Kojo Mensah"), title: "Rev.", referenceId: "P9" }, undefined, refs);
  assert.equal(s.registrations[0].data.referenceId, "P9", "linked without the office");
  assert.equal(s.registrations[0].data.title, "Rev.");
});
test("19 Dec: a pastor on our records who signs up as a bishop is offered the record; the office confirms him", () => {
  const refs = [{ id: "P9", role: "pastor", title: "Pastor", name: "Kojo Mensah", organization: "First Love", bishop: "Ama Bishop" }];
  assert.deepEqual(referenceMatches(referenceIndex(refs), { name: "Kojo Mensah" }, "bishop").map((m) => m.reference.id), ["P9"]);
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Kojo Mensah"), referenceId: "P9" }, undefined, refs);
  assert.equal(s.registrations[0].data.referenceId, "P9", "linked to his record");
  assert.equal(s.profiles[0].bishopApproved, false, "not approved on the spot: the office confirms");
  s = applyAction(s, office, "approveBishop", { userId: bishop.id }, undefined, refs);
  const rec = overlayReferences(refs, s).find((p) => p.id === "P9");
  assert.equal(rec.role, "bishop");
  assert.equal(rec.bishop, "", "no longer anyone's pastor");
});
test("19 Dec: a Reverend on our records who signs up as a bishop is offered the record too; the office confirms him", () => {
  const refs = [{ id: "P8", role: "pastor", title: "Rev.", name: "Yaw Boateng", organization: "First Love", bishop: "Ama Bishop" }];
  assert.deepEqual(referenceMatches(referenceIndex(refs), { name: "Yaw Boateng" }, "bishop").map((m) => m.reference.id), ["P8"]);
  let s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Yaw Boateng"), referenceId: "P8" }, undefined, refs);
  assert.equal(s.registrations[0].data.referenceId, "P8");
  assert.equal(s.profiles[0].bishopApproved, false);
  s = applyAction(s, office, "approveBishop", { userId: bishop.id }, undefined, refs);
  const rec = overlayReferences(refs, s).find((p) => p.id === "P8");
  assert.equal(rec.role, "bishop");
  assert.equal(titleFor(rec), "Bishop");
});

test("22 Dec: a bishop may leave year ordained blank (pastor to bishop); a Reverend still gives it", () => {
  const s = applyAction(emptyState(), bishop, "submit", { ...profile(bishop, "bishop", "Ama Bishop"), yearOrdained: "" });
  assert.equal(s.registrations.length, 1);
  assert.throws(() => applyAction(emptyState(), other, "submit", { ...profile(other, "bishop", "Kofi Bishop"), yearOrdained: "20x" }), /year you were ordained/);
  assert.throws(() => applyAction(emptyState(), pastor, "submit", { ...profile(pastor), title: "Rev.", yearOrdained: "" }), /year you were ordained/);
});
