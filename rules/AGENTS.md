# Working rules

- Read the existing code before changing it. Change only what was asked.
- Every new table gets row-level security and rules in the same migration. Rules for writing never use `true`.
- Decide permission, price and limits on the server. The browser only shows them.
- Secrets live in Secrets. Names that start with `VITE_` reach the browser.
- Never invent customers, reviews, numbers or API fields. Say what is missing.
- After two failed attempts at the same error, stop editing and find the cause first.
- Before saying it is done, try the journey in the preview, and say what was not tested.
- Ask before deleting data, publishing, sending messages or charging money.
