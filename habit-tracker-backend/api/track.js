const { createClient } = require('@supabase/supabase-js');

// Standard CORS handler allowing Chrome Extensions to communicate with Vercel
const setCorsHeaders = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
};

module.exports = async (req, res) => {
  setCorsHeaders(res);
  
  // Handle preflight requests from the browser
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { user_id, domain, duration_seconds } = req.body;

  // Validation
  if (!user_id || !domain || duration_seconds === undefined) {
    return res.status(400).json({ error: 'Missing required payload fields' });
  }

  // Initialize Supabase admin client
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Insert data
  const { error } = await supabase
    .from('site_logs')
    .insert([{ user_id, domain, duration_seconds }]);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ success: true, message: "Logged successfully" });
};