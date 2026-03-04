'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Send, CheckCircle2, UploadCloud, FileText, RefreshCw } from 'lucide-react';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

interface Job {
  id: string;
  title: string;
  company: string;
  job_link: string;
  description_tags: string;
  score: number;
  reason: string;
  draft: string;
  created_at: string;
}

export default function LeadFeed() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [isUploading, setIsUploading] = useState(false);
  const [resumeUploaded, setResumeUploaded] = useState(false);

  const fetchJobs = useCallback(async () => {
    if (!supabaseUrl || !supabaseKey) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data, error } = await supabase
      .from('jobs')
      .select('*')
      .gte('score', 70)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching jobs:', error);
    } else {
      setJobs(data as Job[]);
    }

    // Check if resume is already uploaded (gracefully handle if table doesn't exist)
    try {
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('id')
        .eq('id', 1)
        .single();
      if (profile) setResumeUploaded(true);
    } catch {
      // Table may not exist yet — that's fine, user just hasn't uploaded a resume
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleSendWhatsApp = async (job: Job) => {
    setSendingId(job.id);
    try {
      const response = await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: job.title,
          company: job.company,
          draft: job.draft,
        }),
      });

      const result = await response.json();
      if (response.ok) {
        setSentIds((prev) => new Set(prev).add(job.id));
      } else {
        alert("Failed to send notification: " + result.error);
      }
    } catch (error) {
      console.error('Error triggering WhatsApp notification:', error);
      alert('An unexpected error occurred while sending the notification.');
    } finally {
      setSendingId(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/pdf" && file.type !== "text/plain") {
      alert("Please upload a valid PDF or TXT file.");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append('resume', file);

    try {
      const response = await fetch('/api/upload-resume', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();
      if (response.ok) {
        setResumeUploaded(true);
        alert(resumeUploaded ? "Resume updated successfully! The Scout will use your new resume next run." : "Resume successfully parsed and vaulted! You can trigger the Scout to analyze jobs using it now.");
      } else {
        alert("Upload failed: " + result.error);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to upload the resume due to a network error.");
    } finally {
      setIsUploading(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'bg-green-500 hover:bg-green-600';
    if (score >= 80) return 'bg-yellow-500 hover:bg-yellow-600 outline-none text-yellow-950 font-medium';
    return 'bg-amber-500 hover:bg-amber-600';
  };

  if (!supabaseUrl && !loading) {
    return (
      <div className="flex h-screen items-center justify-center p-8 text-center text-muted-foreground">
        <h2>Please configure Supabase environment variables in .env.local</h2>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-900 py-12 px-4 sm:px-6 lg:px-8 font-sans selection:bg-emerald-500/30">
      <div className="max-w-4xl mx-auto">
        <div className="mb-12 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl drop-shadow-sm">
            The Showcase
          </h1>
          <p className="mt-4 text-xl text-slate-400 font-medium">
            High-quality remote leads, curated by AI for <span className="text-emerald-400">Tayyab</span>.
          </p>
          <button
            onClick={fetchJobs}
            disabled={loading}
            className="mt-4 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-400 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing...' : 'Refresh Jobs'}
          </button>

          <div className="mt-8 flex justify-center">
            <div className={"flex items-center gap-4 px-6 py-4 rounded-xl border backdrop-blur-sm " + (resumeUploaded ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300" : "bg-slate-800/50 border-slate-700 text-slate-300")}>
              {resumeUploaded ? (
                <>
                  <FileText className="h-6 w-6 text-emerald-400" />
                  <div className="text-left leading-tight">
                    <p className="font-bold text-emerald-400">Resume Vaulted</p>
                    <p className="text-sm opacity-90">The AI is currently evaluating jobs against your background.</p>
                  </div>
                </>
              ) : (
                <div className="text-left leading-tight mr-4">
                  <p className="font-bold text-slate-200">No Resume Found</p>
                  <p className="text-sm text-slate-400">Upload a PDF so the AI can match your exact skills.</p>
                </div>
              )}
              <label className="relative cursor-pointer bg-emerald-600 hover:bg-emerald-500 transition-colors text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-sm flex items-center gap-2">
                {isUploading ? (
                  <><div className="h-4 w-4 rounded-full border-2 border-t-transparent animate-spin inline-block"></div> Parsing...</>
                ) : resumeUploaded ? (
                  <><UploadCloud className="h-4 w-4" /> Update Resume</>
                ) : (
                  <><UploadCloud className="h-4 w-4" /> Upload PDF</>
                )}
                <input type="file" accept=".pdf,.txt" className="sr-only" onChange={handleFileUpload} disabled={isUploading} />
              </label>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-24 text-slate-500 animate-pulse text-lg flex items-center justify-center gap-3">
            <div className="h-5 w-5 rounded-full border-2 border-t-emerald-500 animate-spin"></div>
            Scanning The Vault...
          </div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-20 text-slate-400 border-2 border-dashed border-slate-700 rounded-xl bg-slate-800/50 backdrop-blur-sm shadow-xl">
            No highly-rated jobs found right now. Run the Scout script to find more!
          </div>
        ) : (
          <div className="space-y-8">
            {jobs.map((job) => (
              <Card key={job.id} className="overflow-hidden border-slate-700/50 bg-slate-800 shadow-xl hover:shadow-2xl hover:border-slate-600 transition-all duration-300">
                <CardHeader className="bg-slate-800/50 border-b border-slate-700 pb-5">
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <CardTitle className="text-2xl font-bold text-slate-100">
                        <a href={job.job_link} target="_blank" rel="noopener noreferrer" className="hover:text-emerald-400 transition-colors focus:underline decoration-emerald-500/50 decoration-2 underline-offset-4">
                          {job.title}
                        </a>
                      </CardTitle>
                      <CardDescription className="text-base font-semibold text-slate-400 mt-1.5 flex items-center gap-2">
                        <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                        {job.company}
                      </CardDescription>
                    </div>
                    <Badge className={"text-sm px-3.5 py-1 shadow-sm " + getScoreColor(job.score)}>
                      {job.score} Match
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="pt-6 bg-slate-800">
                  <div className="mb-7">
                    <h4 className="text-xs uppercase tracking-widest font-bold text-slate-500 mb-2.5 flex items-center gap-2">
                      <span className="h-px bg-slate-700 w-6"></span> AI Assessment
                    </h4>
                    <p className="text-slate-300 leading-relaxed font-medium">
                      {job.reason}
                    </p>
                  </div>

                  <div className="bg-slate-900/50 p-5 rounded-xl border border-slate-700/50 shadow-inner">
                    <h4 className="text-xs uppercase tracking-widest font-bold text-slate-500 mb-3 flex items-center gap-2">
                      <span className="h-px bg-slate-700 w-6"></span> Draft Proposal
                    </h4>
                    <pre className="text-emerald-50/90 whitespace-pre-wrap font-sans text-sm italic border-l-4 border-emerald-500/50 pl-4 py-1">
                      {job.draft}
                    </pre>
                  </div>
                </CardContent>

                <CardFooter className="bg-slate-800/80 pt-5 pb-5 border-t border-slate-700 flex justify-between items-center px-6">
                  <div className="text-xs text-slate-500 truncate max-w-sm font-medium flex items-center gap-1.5" title={job.description_tags}>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                    </svg>
                    {job.description_tags}
                  </div>
                  <Button
                    onClick={() => handleSendWhatsApp(job)}
                    disabled={sendingId === job.id || sentIds.has(job.id)}
                    className={"shadow-md transition-all font-semibold " + (sentIds.has(job.id) ? "bg-emerald-600/20 text-emerald-400 border-emerald-500/30 hover:bg-emerald-600/30" : "bg-emerald-600 hover:bg-emerald-500 text-white")}
                    variant={sentIds.has(job.id) ? "outline" : "default"}
                  >
                    {sendingId === job.id ? (
                      <span className="animate-pulse flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full border-2 border-t-transparent animate-spin inline-block"></span> Sending...
                      </span>
                    ) : sentIds.has(job.id) ? (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Sent Document
                      </>
                    ) : (
                      <>
                        <Send className="mr-2 h-4 w-4" />
                        Send Draft to WhatsApp
                      </>
                    )}
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
