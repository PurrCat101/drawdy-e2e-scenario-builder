# Writing a flow: the text syntax

[← Back to the README](../README.md)

Everything can be written in the text, so no UI is needed.
The words are English; the labels you write can be in any language.

This is the starter template, the note that **Template** drops on the board. It is the standard example for everything below: the `#` lines explain each piece of the syntax as it is used, and the tables after it list the same pieces.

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

## Lines

| A line that starts with | Is |
| --- | --- |
| `@builder` | the marker: the note is a flow (must be the first line) |
| `@title name` | the title of the drawn frame |
| `1.` or `1)` (a number) | a **step**. The number is how `loop to step` refers to it |
| `-` (also `*`, `•`) | a **choice** of the step above |
| `setup:` `data:` `expect:` `req:` | a **field**: setup (what must be in place before the test), test data, expected result, requirement id. `given:` and `then:` are read as `setup:` and `expect:`. See [Fields](#fields). Several requirement ids go on one line, separated by commas. The scenario frame header lists each requirement with the scenarios that pass it (a step's `req` counts for every scenario through the step, a choice's for every scenario that takes it) and names any requirement the chosen mode leaves out |
| `needs:` `sets:` | a **path rule** of a choice: the tags a path must already have to take it, and the tags it adds. Written on lines of their own under the choice, one line each (see [Options](#options)). Not for a step |
| `#` or `//` | a comment (ignored) |

A field belongs to the step if it comes before the step's first choice, and to
the last choice above it otherwise. A value can go on over the next lines;
start such a line with `\` if it would look like a step, a choice or a field
(`\- not a choice`). Blank lines are fine anywhere. **Indentation is never
needed**: a note may not keep it, so a line is told apart by how it starts.

## Fields

A field is a line `name: text` under a step or a choice. There are four:

| Field | Holds | Also read as |
| --- | --- | --- |
| `setup:` | what must be in place before the test, that the earlier steps did not already put there | `given:` |
| `data:` | the test data | |
| `expect:` | the expected result: a value to assert (a number, a status, a code) | `then:` |
| `req:` | requirement ids | |

Write only what is needed. In the Test steps table a row shows the `setup:` of its step
and then the one of its choice, and the earlier steps of the scenario are the rows above it,
so the normal path needs no `setup:` on its choice. Put a `setup:` on a choice only when it
needs something different, such as `setup: the stock of the product is 0` on `Out of stock`.
A `setup:` on the step applies to all its choices.

`given:` and `then:` are Gherkin’s words and are read exactly like `setup:` and `expect:`,
but the syntax is not Gherkin: there is no `When` or `And` (the action is the choice itself) and no
`Feature`, and the scenarios are not written by hand but made from every path of the flow. The
extension writes the first names (`setup:`, `expect:`) back, whichever you typed. A field written
twice on one step or choice, under either name, keeps both texts, one after the other.

`setup:` is not `needs:`. `setup:` is text for the person who runs the test; `needs:` is a
condition the extension checks to decide which paths exist (see [Options](#options)).

## What a choice does

Put one of these after the label of a choice (`- label -> something`). The
words are `end`, `loop`, `next`, in any letter case; `->` can also be
written `→` or `=>`.

| Write | Meaning |
| --- | --- |
| `- label` | continue to the next step (a normal path) |
| `- label -> end` | **negative**: the flow ends here |
| `- label -> loop` | go round the **same step** again |
| `- label -> loop to step 3` | go **back to step 3** (the step number written before the step's name) |
| `- label -> loop max 2` | limit the rounds: `max 2`. Default 1, up to 9. Works with both forms of `loop`, e.g. `-> loop to step 3 max 2` |
| `- label -> next` | continue (the default, written out; use it with `[negative]`) |

## Options

Optional, in square brackets at the end of a choice, separated by commas. `sets` and `needs` are better as lines of their own under the choice (`sets: lv1`, `needs: lv1 and premium`), so a long rule does not push the label out of sight; the bracket spelling `[sets lv1, needs premium]` still works and gives the same scenarios. If both are written on one choice, the line wins and the extension warns.

| Write | Meaning |
| --- | --- |
| `P1` `P2` `P3` | priority of the scenario: a scenario takes the most important (lowest) number on its path, so a path with a P1 choice is P1. Choices without a `P` do not count; no `P` on the whole path = P2 |
| `negative` | a failing choice that does not end the flow (`end` is already negative) |
| `distinct` | on a `loop to step N`: the next round offers only the choices not taken yet at the step it goes back to (the steps after it are free), and rounds that differ only in order count once. For "add another item": `- add more -> loop to step 3 [distinct]` gives A, B, A+B, not A+A or B+A as well. Ends and loops at those steps stay available |
| `sets lv1` (or the line `sets: lv1`) | marks the path with a tag (several: `sets lv1 lv2`) |
| `needs lv1 and premium` (or the line `needs: lv1 and premium`) | only reachable if the path already has these tags. Words: `and`, `or`, `not` (or `!`). `or` binds tighter than `and`, and there are no brackets: `needs !premium or lv2` and `needs premium and lv1` |

## The one-line form

The earlier short form still works, for small flows. Steps are separated by `>`,
the choices of a step go in parentheses separated by `|`:

```
@builder
Select Products (Shirt | Shoes) > Add to Shopping Cart (Added | !Out of stock) > Select Shipping Methods (Standard | Express)
```

| Write | Meaning |
| --- | --- |
| `!label` | negative, the flow ends |
| `-label` | negative, the flow continues |
| `~3 label` | go back to step 3 (`~` alone repeats the same step); `!~4` / `-~4` is negative and loops |
| `label [P1 tag=x need=a,b max=2]` | options. `need`: `,` = and, `/` = or, `!` = not. `max` = rounds of a loop |
| `@all` `@pair` `@min` (first word) | the mode, instead of the panel's switch |

A text is read in the block form when any line starts with a number or a `- `
bullet, and as the one-line form otherwise. In both forms a line that starts with
`#` or `//` is a comment.

## Reading problems

A problem in the text is shown with its line (in the panel while you type), for example `Line 5: Unknown option "negativ" in [ ] (did you mean negative?)`.
The extension points out unknown words with the closest known one, a `loop to step` pointing to a
step that does not exist, repeated or out-of-order step numbers, a choice with
no step, a field with a typo, and so on.
