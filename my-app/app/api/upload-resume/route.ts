import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

export async function POST(req: Request) {
    try {
        const formData = await req.formData();
        const file = formData.get('resume') as File;

        if (!file) {
            return NextResponse.json({ error: 'No resume file uploaded' }, { status: 400 });
        }

        // Read the file into a buffer
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // Parse text from the file
        let parsedText = '';
        if (file.type === 'application/pdf') {
            // Use our safe wrapper that skips pdf-parse's broken debug mode
            const { default: pdfParse } = await import('../../../lib/pdf-parse-safe');
            const pdfData = await pdfParse(buffer);
            parsedText = pdfData.text;
        } else if (file.type === 'text/plain') {
            parsedText = buffer.toString('utf-8');
        } else {
            return NextResponse.json({ error: 'Unsupported file type. Please upload a PDF or TXT file.' }, { status: 400 });
        }

        if (!parsedText.trim()) {
            return NextResponse.json({ error: 'Could not extract text from the document.' }, { status: 400 });
        }

        // Save strictly to the 'user_profiles' table under ID 1 representing the singular User
        const { error: upsertError } = await supabase
            .from('user_profiles')
            .upsert({
                id: 1,
                resume_text: parsedText,
                updated_at: new Date().toISOString()
            }, { onConflict: 'id' });

        if (upsertError) {
            console.error('Supabase error saving resume:', upsertError);
            return NextResponse.json({ error: 'Database error saving resume text: ' + upsertError.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, message: 'Resume processed and saved successfully' });

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Failed to process resume';
        console.error('Error parsing resume:', error);
        return NextResponse.json(
            { error: message },
            { status: 500 }
        );
    }
}
