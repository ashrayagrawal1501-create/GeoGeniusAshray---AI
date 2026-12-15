# AskSpace

A student learning workspace with grade-specific notes, AI doubt support, quizzes, flashcards and progress tracking.

## Existing services
- Firebase Authentication and Firestore
- Express server with Gemini AI
- Optional Tavily research when configured

## Local setup
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Add `GOOGLE_API_KEY` to your environment (and optionally `TAVILY_API_KEY`).
4. Run `npm start`.

## Deployment
Keep the existing Render service and GitHub repository. Add the environment variables in Render; never commit `.env` or API keys.

## Notes
- Grades 6–8 are enabled. Grades 9–12 are marked Coming Soon.
- Notes are stored in the existing Firestore `notes` collection.
- The quiz builder renders interactive multiple-choice questions and calculates a score in the browser.
- Flashcards reveal answers when clicked.
- File attachment selection in the doubt composer is a visual placeholder; this frontend version does not upload those files to the AI.
- Quiz and flashcard generation currently uses uploaded note titles and chapter metadata as guidance, not extracted PDF text.
- Announcement attachments are selected in the interface but require Firebase Storage integration before they can be uploaded.
