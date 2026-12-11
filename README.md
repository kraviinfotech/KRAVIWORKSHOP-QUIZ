# Computer Quiz Platform (React + Netlify Functions + Netlify Blobs)

## Deploy
Needs Node.js 20+ and a free Netlify account. Drag-and-drop deploy will NOT work (the backend would be missing).

    npm install
    npx netlify-cli login
    npx netlify-cli init            # choose: create a new site (manual setup is fine)
    npx netlify-cli env:set ADMIN_PASSWORD "your-strong-password"
    npx netlify-cli env:set WORKSHOP_CODE "BCS2026"
    npx netlify-cli deploy --build --prod

Student link: https://YOUR-SITE.netlify.app
Admin page:   https://YOUR-SITE.netlify.app/#admin

After the student registration form, students complete an internship form, view the organizer's payment QR, pay ₹350, and upload a JPG/PNG/WEBP proof image (max 2 MB). Admins upload or replace the QR in the dashboard and review proofs under **Internship Payments**, where they can mark payment pending, verified, or rejected.

## Local run
    npx netlify-cli dev --command "npx vite --host 127.0.0.1" --target-port 5173

Open the Vite URL shown in the terminal (for example, `http://127.0.0.1:5174/`). Vite proxies `/api` requests to Netlify Dev on port 8888, so keep the terminal running while using the app.

## Edit
- Questions and answers: netlify/lib/questions.mjs
- Time limit: MINUTES in netlify/lib/app.mjs (also update the instructions text in src/Student.jsx)
