# GeoGenius AI

A classroom chatbot starter website with:
- AI-generated answers through the Google Gemini Responses API
- Optional live web search with source links
- Grade 8-friendly teaching instructions
- Optional shared classroom password
- Responsive layout for phones and computers

## Important
An adult/teacher should own and manage the API account, API key, billing and hosting. Never put an API key in browser code or share it with students. API usage may cost money. Web search has separate usage pricing.

## Run on a computer
1. Install Node.js (LTS).
2. Extract this folder.
3. Open a terminal in this folder and run: `npm install`
4. Copy `.env.example` to `.env`.
5. An adult/teacher adds the API key to `.env`. Keep `.env` private.
6. Optional: set `ACCESS_PASSWORD` in `.env` to a classroom password.
7. Run `npm start`.
8. Open `http://localhost:3000`.

## Share with classmates
To make a public link, deploy the project to a Node.js hosting provider. Set `GOOGLE_API_KEY`, `OPENAI_MODEL`, and optionally `ACCESS_PASSWORD` as private environment variables in the host dashboard. Do not upload `.env` or your API key.
If no password is set, anyone who receives or is forwarded the link can use it. A shared password is a simple classroom gate, not individual student accounts. Ask a teacher/adult to help with hosting and API billing.

## Customise the lesson
Edit `chapterNotes` and `systemInstructions` in `server.js` to add the teacher's lesson notes. The server keeps the API key private.


## Gemini setup
1. In this folder, open `.env` in Notepad.
2. Put your Gemini API key after `GOOGLE_API_KEY=`. Do not share the key with students or post it online.
3. Save the file.
4. In Command Prompt, run `npm install` and then `npm start`.
5. Open `http://localhost:3000` in your browser.

A free quota may be available, but limits and eligibility can vary by country, account and model. Check Google's current AI Studio terms. If Google asks for age or guardian approval, follow those requirements; do not enter payment details without a parent/guardian.
