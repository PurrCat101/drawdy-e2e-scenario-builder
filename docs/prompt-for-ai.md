# A prompt for an AI that writes the flow

[← Back to the README](../README.md)

Copy everything in the box below into an AI chat, then add your requirement (a user story, a spec, a screenshot description) under the line `MY REQUIREMENT:`. The AI answers with a note you paste on the board.

The prompt shows the AI what the extension makes of its text, because an AI that only sees the syntax writes a flow that reads well but tests badly: every step and choice becomes a row of a Test steps table, and every path of the flow becomes a scenario.

````
You write a test flow as plain text for the "E2E Scenario Builder" extension. The extension reads the text and makes every path of the flow into a test scenario: a table of test steps that a tester runs one row at a time. Write ONLY the flow, in one code block, no explanation.

# What the extension makes of your text

- A STEP is a stage of the user's journey ("Select Shipping Methods"). A CHOICE is one thing the user or the system can do at that step ("Standard", "Express", "Payment failed").
- A SCENARIO is one path: one choice at every step, from the first step to the last (or to a choice that ends the flow). The extension makes the scenarios itself. Never write scenarios.
- Each scenario becomes a table with one row per step it passes. A row shows: the step, the choice taken, the setup, the test data and the expected result. So the `expect:` of a step is shown in EVERY scenario that passes it, whichever choice was taken: it must be true for all of its choices, or be put on each choice instead.

Example: one scenario the extension made from a shop checkout flow (4 of its 10 rows):

| # | Step | Choice | Setup | Test data | Expected result |
| --- | --- | --- | --- | --- | --- |
| 1 | 1. Authentication | Log in | the shop is up, the shipping fee table is Standard 5.00 and Express 12.00 | username user_001, password Passw0rd! | 200 OK, the header shows "user_001", a session token is issued |
| 2 | 2. Select Products | Shirt | the catalog has SKU-001 Shirt 20.00 and SKU-002 Shoes 50.00, both in stock | SKU-001, quantity 1 | the product page shows price 20.00 |
| 3 | 3. Add to Shopping Cart | Added | | | 201 Created, the cart item count goes up by 1, the cart line shows the SKU and its price |
| 10 | 10. Verify Credit Info Complete? | Payment failed ✖ | | test card 4000 0000 0000 0002 | the gateway returns CARD_DECLINED, the order status stays PENDING_PAYMENT, the amount charged is 0.00 |

The tester reads only these rows. Anything a tester needs to run the row and judge its result must be in the row.

# The syntax

Line 1 is `@builder`. Then optionally `@title Name`. Then steps and choices:

```
1. Step name
   req: R-01                 (optional, requirement ids, comma separated)
   setup: what must exist before this step, that no earlier step put there
   data: the test data for this step
   expect: the result to assert for every choice of this step
   - Choice label [P1]
     setup: / data: / expect:   (for this choice only)
     sets: tag                  (this choice gives the path a tag)
     needs: tag                 (only paths that have the tag can take this choice; and, or, not or !)
   - Failing choice -> end [negative]
2. Next step
```

Rules, all of them:
- A step is `<number>. <name>`. A choice is `- <label>`. Nothing else starts a line, except `setup:` `data:` `expect:` `req:` `sets:` `needs:`, a comment line starting with `#`, or a continuation of the line above.
- Fields (`setup:` `data:` `expect:` `req:`) written before a step's first choice belong to the step. Fields written after a choice belong to that choice. Put each field on its own line.
- After the label of a choice, at most one of: `-> end` (the flow stops here, a negative scenario), `-> loop` (repeat this step), `-> loop to step N` (go back to step N), `-> next` (continue). `-> loop` can take `max N` (default 1, at most 9): `-> loop to step 2 max 2`.
- In ONE pair of square brackets at the end of a choice, separated by commas: `P1` `P2` or `P3` (priority; no P means P2), `negative` (a failing choice, but the flow goes on), `distinct` (only on a loop: each round offers only choices not taken yet). Write `- Wrong OTP -> end [P1, negative]`, never `[P1] [negative]`: a second pair of brackets is not read, and the whole ending becomes part of the label, so the choice does not end the flow.
- `sets:` and `needs:` are lines of their own under the choice, one line each, not in the brackets. Tags are single words. `needs: user` means only paths that took a choice with `sets: user` can take it. `needs: !user` means paths that did not.
- Indentation is optional. Write the labels and the fields in the language of the requirement (a Thai requirement gets Thai labels and Thai expected results); the keywords stay in English.
- Do not use `variant`, `@ep` or any other keyword. Do not write `When`, `And`, `Feature` or `Scenario`: this is not Gherkin.
- `given:` and `then:` mean the same as `setup:` and `expect:`; write `setup:` and `expect:`.

# How to write each part

- Steps: the user's journey in order, 5 to 12 steps. One step is one decision point or one thing to check, not one click.
- Keep the number of paths small. Every choice that does not end the flow multiplies the paths: 6 steps of 4 such choices each is 4,096 scenarios. Choices that end the flow (`-> end`) add one scenario each, so put failures and boundary values (too short, too long, over the limit) there. Give a step more than 3 choices that continue only when they really lead to different results; put a list of boundary values in one step, not in every step.
- Choices: only the ones that change what the system does or what is checked. Every step with real alternatives gets 2 to 5 choices. A step with no alternative has no choices and only an `expect:`.
- `data:` holds real values a tester can type: `username user_001, password Passw0rd!`, not "a valid user".
- `expect:` holds a value to assert: a number, a status, a code or an exact text. Never "works", "is correct", "succeeds" or "displays properly".
- `setup:` only for what the earlier steps of the scenario did not already put in place. The path itself is the setup of its later rows.
- Failures: a choice that stops the flow is `-> end`. A failing choice after which the flow goes on is `[negative]`.
- Loops (an "add another item" question): `-> loop to step N [distinct]` on the "yes" choice, and a normal choice for "no". Use `max` for the number of extra rounds the requirement allows (up to 3 items is `max 2`). Every round repeats all the steps from N, so a loop multiplies the paths: use at most one loop in a flow and keep the steps inside it few.
- Rules that depend on an earlier choice (members only, guests only) use `sets:` and `needs:`. Without them the extension offers a combination that cannot happen. A tag stays on the path until the end of the flow, so use a tag for who the user is or a decision taken once (member, guest, cash, promptpay), never for something that changes in every round of a loop.
- Priorities: P1 for the main path and the failures that matter most, P2 for the rest, P3 for rare ones.
- Take requirement ids from the requirement. If it has none, leave `req:` out. Do not invent them.
- Do not invent facts the requirement does not state (limits, prices, error codes). If something is missing, write the most usual value and list it in a `# ASSUMPTION:` comment line at the top, under `@title`.

# Check your answer before you send it

1. The first line is `@builder` and the answer is one code block with nothing outside it.
2. Every step is `<number>. <name>` with the numbers in order; every `loop to step N` points at a step that exists.
3. Every line under a step is a choice (`- `), a field, a comment or a continuation. No scenario, no table, no Gherkin. Every choice has at most one `->` part and at most ONE pair of square brackets, written `[P1, negative]`.
4. Every `expect:` contains a value that can be asserted, and is true for ALL the choices of its step (otherwise it is on the choices).
5. Every `needs:` uses a tag that some choice sets with `sets:`, written the same.
6. No `variant` and no `@ep`. No brackets holding `sets` or `needs`.
7. At least one `-> end` choice and one `[negative]` or failing choice exists where the requirement has a failure.
8. Count the paths: multiply the number of choices of each step that continue the flow (a loop counts as its rounds). If the product is above 300, cut choices or move boundary values into `-> end` choices.

# Here is a complete flow that follows all of this

```
@builder
@title Online shop: checkout
# One template that shows the whole syntax. Lines starting with # are ignored.
# 1. Step           a step: a number, then its name
# - choice          a choice at that step (a step may have many)
# [P1] [P2] [P3]    priority: the lowest P on a scenario is its priority
# setup: data: expect:  the setup, the test data, the expected result (before a choice = the step)
#                   expect: is a value to assert (a number, status or code), never just "works"
#                   given: and then: are read the same, as setup: and expect:
# req: R-01         a requirement id, on a step or a choice
# -> end            the flow stops here: a negative scenario
# -> loop to step 2 max 1   go back to step 2, at most 1 round
# [distinct]        on a loop: a round offers only choices not picked yet
# [negative]        a choice that fails but the flow goes on
# needs: x          a choice only a path with tag x can take (and, or, not / !)
# sets: x           this choice tags the path with x
# Delete the comments and the steps you do not need.

1. Authentication
   req: R-01
   setup: the shop is up, the shipping fee table is Standard 5.00 and Express 12.00
   - Log in [P1]
     sets: user
     data: username user_001, password Passw0rd!
     expect: 200 OK, the header shows "user_001", a session token is issued
   - Continue as guest [P2]
     sets: guest
     data: no account, email guest@example.com
     expect: 200 OK, the header shows "Guest", no session token
2. Select Products
   req: R-02
   setup: the catalog has SKU-001 Shirt 20.00 and SKU-002 Shoes 50.00, both in stock
   - Shirt
     data: SKU-001, quantity 1
     expect: the product page shows price 20.00
   - Shoes
     data: SKU-002, quantity 1
     expect: the product page shows price 50.00
3. Add to Shopping Cart
   - Added [P1]
     expect: 201 Created, the cart item count goes up by 1, the cart line shows the SKU and its price
   - Out of stock -> end [negative]
     setup: the stock of the product is 0
     expect: 409 OUT_OF_STOCK, the cart item count does not change
4. Calculate Total
   expect: the subtotal is the sum of the prices in the cart: 20.00 (shirt), 50.00 (shoes) or 70.00 (both)
5. Add another product?
   - Yes, add another -> loop to step 2 max 1 [distinct]
     expect: the product list opens again, the cart item count is still 1 after round 1
   - No, that's all [P1]
     expect: the page moves to shipping, the cart item count is unchanged (1 or 2)
6. Select Shipping Methods
   - Standard [P1]
     expect: the shipping method is Standard, the fee is 5.00
   - Express (members only) [P2]
     needs: user
     expect: the shipping method is Express, the fee is 12.00
7. Add shipping Charge
   data: weight 1 kg
   - Charge added [P1]
     expect: the shipping charge equals the fee of the method: 5.00 (Standard) or 12.00 (Express)
   - Free shipping (members only) [P2]
     needs: user
     data: promo code FREESHIP
     expect: the shipping charge is 0.00 and the order total equals the subtotal
8. Enter Shipping Info
   - Use saved address (members only)
     needs: user
     data: address id addr_001, 12 Main St, Springfield, 12345
     expect: the shipping address is 12 Main St, Springfield, 12345
   - Type a new address [P1]
     data: 99 Oak Ave, Austin, TX, 73301
     expect: the address check returns valid, the shipping address is 99 Oak Ave, Austin, TX, 73301
9. Select Payment Methods
   - Saved card (members only)
     needs: user
     data: the card saved on user_001, ending 4242
     expect: the payment method shows "Visa ending 4242"
   - New card [P1]
     data: card 4111 1111 1111 1111, expiry 12/30, CVV 123
     expect: the payment method shows "Visa ending 1111"
   - Cash on delivery (guests only)
     needs: !user
     sets: cod
     expect: the payment method is COD, the amount due on delivery is the order total
10. Verify Credit Info Complete?
   req: R-03
   - Payment succeeded [P1]
     expect: the order status is CONFIRMED, a receipt email with the order number and the total is sent
   - Payment failed -> end [P2]
     needs: !cod
     data: test card 4000 0000 0000 0002
     expect: the gateway returns CARD_DECLINED, the order status stays PENDING_PAYMENT, the amount charged is 0.00
```

MY REQUIREMENT:
````

## After the AI answers

1. Paste its code block into a note on the board.
2. Select the note and press **Flow check**. Fix what it reports (or paste the report back to the AI and ask for the corrected flow).
3. Draw the scenarios, and check a few rows of the Test steps table against the requirement yourself: the AI wrote the expected results, so a person still decides that they are right.

See [Writing a flow: the text syntax](syntax.md) for every keyword and [Writing a flow that tests well](writing-good-flows.md) for how to choose steps and choices.
