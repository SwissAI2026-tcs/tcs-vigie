# Meeting Notes 17:00 - 18:15 Friday

## How to Win this Hackathon (from their slides)

**Technical Functionality & AI**

- Does the solution work?

- OIs the implementation technically sound and reproducable?



**User Experience**

- Is the solution intuitive?

- Is it useful?

- Is it easy to use?



**Agentic Depth**

- Do autonomous agents handle complex logic? (N/A if we are not using agents)



**Originality and fun factor**

- Is the solution novel, surprising or creatively engaging?



**Potential & Market Impact**

- Does it address a relevant problem?

- Can it grow beyond the hackathon?



# How to Lose a Hackathon (the organisers)

Lack of communication in the team. They recommend regular catch-up meetings.



## Confirmation of Scope (from a vote & discussion)

### **Two lines of defence**

**Line 1: Non-native Mobile app (works even in airplane mode)**

- Users must opt-in to pseudonymised data sharing when app is installed

- Users must be able to opt-out later

- QR scanner for invoices

- QR scanner for parking stickers

- Invoice PDF upload

- User give input with buttons (yes / no) etc

- Report is automatic, if user has opted-in for data sharing.

- Gamification (some kind of tracking of how well the user is doing)



**Line 2: AI assisted back end**

Hashes (digital finggerprints) of relevant pseudonymised data is collected

Perhaps only suspect data is sent (not sent if invoice has no fraud signals)

Matching hashes for multiple users are used to give signals of wide scale fraud

Hosted on Infomaniak services

Uses Apertus model if possible

Has an easily configurable LLM model selector



## What we wont include and why?

**Agentic AI**

I asked a question during the presentations in the morning about "what use-case do you recommend NOT using Apertus for" Their answer was "agentic AI".

- Agentic AI will not work off-line.

- Agentic AI is slow to give an answer.

- The quality of the answer can be bad depending on the model.

- Adding a chat feature in the app is too clumsy for the target user group.

- The functionality we need for the Hackathon can be developed without using agents.



**SMS and pasting text**

For the MVP we should show two or three features working really well, and not try to do everything.  SMS can be on the roadmap. Telco's and Apple etc are already dealing with that anyway.

An MVP is a "minimal" viable product not a fully featured app.

Its better to show something small & manageable working really well, than look foolish in a demo or run out of time and not fnish it.



## Presentation

3 slides

1. Definition of the problem (1 minute)

2. Our proposed solution (1 minute)

3. Demo (1 minute)

4. Questions for 2 minutes



Demo 

- A fake invoice and a real one

- A fake parking QR code and a real one

- A QR link on the last slide with our demo app link








