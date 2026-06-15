const { createClient } = require('@supabase/supabase-js');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const setCorsHeaders = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
};

module.exports = async (req, res) => {
  setCorsHeaders(res);
  
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { user_id } = req.body;
  if (!user_id) {
    return res.status(400).json({ error: 'Missing user_id' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Calculate timestamp for exactly 7 days ago
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  // Fetch only the relevant logs
  const { data: logs, error } = await supabase
    .from('site_logs')
    .select('domain, duration_seconds')
    .eq('user_id', user_id)
    .gte('created_at', sevenDaysAgo.toISOString());

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!logs || logs.length === 0) {
    return res.status(200).json({ 
      analysis: "Not enough data collected yet. Continue browsing to generate your first habit report!" 
    });
  }

  // Aggregate time spent per domain locally before sending to LLM
  const domainTimes = {};
  logs.forEach(log => {
    domainTimes[log.domain] = (domainTimes[log.domain] || 0) + log.duration_seconds;
  });

  // Format into a human-readable, token-efficient list sorted by duration
  const formattedData = Object.entries(domainTimes)
    .sort((a, b) => b[1] - a[1])
    .map(([domain, seconds]) => {
      const minutes = Math.floor(seconds / 60);
      return minutes > 0 ? `- ${domain}: ${minutes} minutes` : null;
    })
    .filter(Boolean) // Remove items with 0 minutes
    .join('\n');

  if (!formattedData) {
     return res.status(200).json({ analysis: "Keep browsing longer to generate meaningful data!" });
  }

  // Initialize Gemini API
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const prompt = `
    You are an expert productivity coach. Analyze the following web browsing data representing the last 7 days for a user.
    
    Data:
    ${formattedData}
    
    Format your response in clean Markdown. Your response should include:
    1. A brief, empathetic summary of their digital diet.
    2. Identification of major productivity blockers or time sinks.
    3. Two actionable, realistic tips to improve their habits.
  `;

  try {
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    return res.status(200).json({ analysis: responseText });
  } catch (llmError) {
    return res.status(500).json({ error: "Failed to generate AI analysis", details: llmError.message });
  }
};