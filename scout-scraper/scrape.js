require('dotenv').config();
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const { GoogleGenAI, Type, Schema } = require('@google/genai');

// 1. Initialize Supabase Client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Error: Please set SUPABASE_URL and SUPABASE_ANON_KEY in your .env file.');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// 2. Initialize Gemini API Client
const geminiApiKey = process.env.GEMINI_API_KEY;

if (!geminiApiKey) {
    console.error('Error: Please set GEMINI_API_KEY in your .env file.');
    process.exit(1);
}

// Ensure you are using the correct GenAI init strategy 
const ai = new GoogleGenAI({ apiKey: geminiApiKey });

const SYSTEM_INSTRUCTION = `You are an expert technical recruiter and outreach specialist tasked with analyzing a job description against a candidate's profile to determine professional compatibility. The candidate is Tayyab Ali Rashid, a Computer Science student at FAST-NUCES with professional experience in the MERN stack (MongoDB, Express, React, Node), Next.js, and AI integration, featuring key projects like RedeemX (a full-stack e-commerce marketplace) and C++ game development. Compare the provided job description to this background and generate a response strictly in JSON format with no introductory or concluding text. The JSON must contain exactly three keys: "score" (an integer from 0-100 representing the technical match), "reason" (a one-sentence explanation of why the candidate is or isn't a fit, specifically mentioning relevant skills or projects like RedeemX), and "draft" (a high-conversion, 3-sentence personalized proposal that addresses the client's likely pain points and highlights how the candidate's specific expertise provides a solution).`;

const responseSchema = {
    type: Type.OBJECT,
    properties: {
        score: {
            type: Type.INTEGER,
            description: 'An integer from 0-100 representing the technical match.',
        },
        reason: {
            type: Type.STRING,
            description: 'A one-sentence explanation of why the candidate is or isn\'t a fit, specifically mentioning relevant skills or projects like RedeemX.',
        },
        draft: {
            type: Type.STRING,
            description: 'A high-conversion, 3-sentence personalized proposal that addresses the client\'s likely pain points and highlights how the candidate\'s specific expertise provides a solution.',
        },
    },
    required: ['score', 'reason', 'draft'],
};

// We now pass the resumeText into the evaluateJob function
async function evaluateJob(job, resumeText) {
    const systemInstruction = `You are an expert technical recruiter and outreach specialist tasked with analyzing a job description against a candidate's profile to determine professional compatibility. The candidate's profile is provided below. Compare the provided job description to this background and generate a response strictly in JSON format with no introductory or concluding text. The JSON must contain exactly three keys: "score" (an integer from 0-100 representing the technical match), "reason" (a one-sentence explanation of why the candidate is or isn't a fit, specifically mentioning relevant skills or projects like RedeemX), and "draft" (a high-conversion, 3-sentence personalized proposal that addresses the client's likely pain points and highlights how the candidate's specific expertise provides a solution).

Candidate's Resume:
${resumeText}`;

    const promptText = `
Job Title: ${job.title}
Company: ${job.company}
Description/Tags: ${job.description_tags}
  `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: promptText,
            config: {
                systemInstruction: systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: responseSchema,
            }
        });

        return JSON.parse(response.text);
    } catch (error) {
        console.error(`AI Evaluation failed for "${job.title}":`, error.message);
        return null; /* Fallback if AI fails */
    }
}

(async () => {
    // 1. Fetch Resume First
    console.log('Fetching your resume from The Vault...');
    const { data: profile, error: profileError } = await supabase
        .from('user_profiles')
        .select('resume_text')
        .eq('id', 1)
        .single();

    if (profileError || !profile || !profile.resume_text) {
        console.error('❌ No resume found! Please upload your resume on the Next.js Lead Feed (Showcase) first before running the Scout.');
        return; // Exit script
    }

    const resumeText = profile.resume_text;
    console.log('✅ Resume loaded successfully (', resumeText.length, ' characters). Starting scraper...\n');

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: { width: 1280, height: 800 }
    });

    const page = await context.newPage();

    try {
        console.log('Navigating to RemoteOK...');
        await page.goto('https://remoteok.com/remote-dev-jobs', { waitUntil: 'domcontentloaded', timeout: 60000 });

        console.log('Waiting for job listings to hydrate...');
        await page.waitForSelector('td.company_and_position h2', { timeout: 30000 });

        // 3. Extract Jobs
        const jobs = await page.$$eval('tr.job', rows => {
            const validJobs = [];
            for (const row of rows) {
                if (row.classList.contains('placeholder')) continue;

                const companyTd = row.querySelector('.company_and_position');
                if (!companyTd) continue;

                const titleEl = companyTd.querySelector('h2');
                const companyEl = companyTd.querySelector('h3');
                const locationEls = companyTd.querySelectorAll('.location');

                const linkEl = companyTd.querySelector('a.preventLink');
                const relativeUrl = linkEl ? linkEl.getAttribute('href') : row.getAttribute('data-url');
                const fullLink = relativeUrl ? `https://remoteok.com${relativeUrl}` : null;

                validJobs.push({
                    title: titleEl ? titleEl.innerText.trim() : 'No Title',
                    company: companyEl ? companyEl.innerText.trim() : 'No Company',
                    job_link: fullLink || `No Link - ${titleEl ? titleEl.innerText.trim() : Date.now()}`,
                    description_tags: Array.from(locationEls).map(el => el.innerText.trim()).join(', ')
                });

                // Let's cap at 5 for now to not exhaust AI tokens wildly during testing
                if (validJobs.length >= 5) break;
            }
            return validJobs;
        });

        console.log(`\n--- Extracted ${jobs.length} jobs from RemoteOK ---`);
        console.log('Checking The Vault & Evaluating with AI...\n');

        let newJobsCount = 0;
        let duplicateJobsCount = 0;

        // 4. Evaluate and Save
        for (const job of jobs) {
            // Check if job exists
            const { data: existingJob, error: searchError } = await supabase
                .from('jobs')
                .select('*')
                .eq('job_link', job.job_link)
                .single();

            if (searchError && searchError.code !== 'PGRST116') {
                console.error(`Error checking job ${job.title}: `, searchError.message);
                continue;
            }

            if (existingJob) {
                console.log(`[Skipped] Duplicate job: ${job.title}`);
                duplicateJobsCount++;
            } else {
                console.log(`[AI Evaluation] Analyzing new job against your resume: ${job.title}...`);

                const aiEvaluation = await evaluateJob(job, resumeText);

                // Define what we are inserting
                const insertPayload = {
                    title: job.title,
                    company: job.company,
                    job_link: job.job_link,
                    description_tags: job.description_tags,
                    is_processed: true, // we processed it immediately with AI
                };

                if (aiEvaluation) {
                    insertPayload.score = aiEvaluation.score;
                    insertPayload.reason = aiEvaluation.reason;
                    insertPayload.draft = aiEvaluation.draft;
                    console.log(`   -> Match Score: ${aiEvaluation.score}/100`);
                }

                // Insert new job
                const { error: insertError } = await supabase
                    .from('jobs')
                    .insert([insertPayload]);

                if (insertError) {
                    console.error(`[Error] Failed to insert ${job.title}:`, insertError.message);
                } else {
                    console.log(`[Inserted] Successfully saved to The Vault.`);
                    newJobsCount++;
                }
            }
        }

        console.log(`\n=== SCAPING COMPLETE ===`);
        console.log(`Processed & Inserted: ${newJobsCount} new jobs`);
        console.log(`Skipped: ${duplicateJobsCount} duplicates`);

    } catch (error) {
        console.error('An error occurred during scraping:', error.message);
    } finally {
        await browser.close();
    }
})();
