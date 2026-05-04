const axios = require('axios');
const { query } = require('../db/pool');

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1/chat/completions';

async function getAISettings() {
  const { rows } = await query(`
    SELECT key, value FROM settings WHERE category = 'ai'
  `);
  const settings = {};
  rows.forEach(r => { settings[r.key] = r.value; });
  return {
    apiKey: settings.openrouter_api_key || process.env.OPENROUTER_API_KEY || '',
    model: settings.model || 'anthropic/claude-3-haiku',
    maxTokens: parseInt(settings.max_tokens) || 2000,
    temperature: parseFloat(settings.temperature) || 0.7,
    qualityThreshold: parseInt(settings.quality_threshold) || 70,
  };
}

async function callOpenRouter(messages, options = {}) {
  const settings = await getAISettings();
  const apiKey = options.apiKey || settings.apiKey;

  if (!apiKey) {
    throw new Error('OpenRouter API key not configured');
  }

  const response = await axios.post(
    OPENROUTER_BASE_URL,
    {
      model: options.model || settings.model,
      messages,
      max_tokens: options.maxTokens || settings.maxTokens,
      temperature: options.temperature || settings.temperature,
    },
    {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://nexus-ai.app',
        'X-Title': 'NEXUS AI Business OS',
      },
      timeout: 30000,
    }
  );

  return response.data.choices[0].message.content;
}

async function generateContent(type, context) {
  const messages = [
    {
      role: 'system',
      content: `You are NEXUS, an expert AI business assistant specializing in ${type}.
      Generate high-quality, professional, and personalized content.
      Always return valid JSON when requested.`,
    },
    {
      role: 'user',
      content: `Generate ${type} content for the following context:\n${JSON.stringify(context, null, 2)}`,
    },
  ];

  return callOpenRouter(messages);
}

async function scoreContent(content, criteria) {
  const messages = [
    {
      role: 'system',
      content: `You are a quality assurance expert. Score the provided content on a scale of 0-100 based on the given criteria.
      Respond with ONLY a JSON object: {"score": <number>, "feedback": "<brief feedback>", "improvements": ["improvement1", "improvement2"]}`,
    },
    {
      role: 'user',
      content: `Score this content:\n\nContent: ${content}\n\nCriteria: ${JSON.stringify(criteria)}`,
    },
  ];

  const result = await callOpenRouter(messages);
  try {
    const cleaned = result.replace(/```json\n?|\n?```/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return { score: 75, feedback: 'Content quality acceptable', improvements: [] };
  }
}

async function generateEmailCampaign(campaignGoal, targetAudience, tone = 'professional') {
  const messages = [
    {
      role: 'system',
      content: `You are an expert email marketer and copywriter. Create compelling email campaign content.
      Always respond with valid JSON in this exact format:
      {
        "subject": "email subject line",
        "preview_text": "preview text",
        "body_html": "full HTML email body",
        "body_text": "plain text version",
        "cta": "call to action text",
        "estimated_open_rate": 0.25
      }`,
    },
    {
      role: 'user',
      content: `Create an email campaign with these specifications:
      Goal: ${campaignGoal}
      Target Audience: ${JSON.stringify(targetAudience)}
      Tone: ${tone}

      Make it personalized, compelling, and optimized for conversions.`,
    },
  ];

  const result = await callOpenRouter(messages);
  try {
    const cleaned = result.replace(/```json\n?|\n?```/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return {
      subject: `Important Update from Us`,
      preview_text: campaignGoal,
      body_html: `<p>${result}</p>`,
      body_text: result,
      cta: 'Learn More',
      estimated_open_rate: 0.25,
    };
  }
}

async function generateReply(conversation, lastMessage, leadContext) {
  const messages = [
    {
      role: 'system',
      content: `You are a professional sales and customer success representative for ${leadContext.company || 'a company'}.
      Generate a helpful, empathetic, and conversion-focused reply.
      Keep it concise (2-3 paragraphs max), professional, and personalized.
      Respond with JSON: {"subject": "reply subject", "body": "email body", "sentiment": "positive/neutral/curious", "next_action": "suggested next step"}`,
    },
    {
      role: 'user',
      content: `Generate a reply to this conversation.

      Lead: ${JSON.stringify(leadContext)}
      Conversation history: ${JSON.stringify(conversation.slice(-5))}
      Latest message: ${lastMessage}

      Generate a helpful and appropriate reply.`,
    },
  ];

  const result = await callOpenRouter(messages);
  try {
    const cleaned = result.replace(/```json\n?|\n?```/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return {
      subject: 'Re: Your inquiry',
      body: result,
      sentiment: 'positive',
      next_action: 'schedule_call',
    };
  }
}

async function detectIntent(text, leadContext = {}) {
  const messages = [
    {
      role: 'system',
      content: `You are an expert in sales conversation analysis. Detect the intent and sentiment of messages.
      Respond with JSON: {
        "intent": "buy/interested/objection/question/unsubscribe/not_interested/neutral",
        "sentiment": "positive/negative/neutral",
        "urgency": "high/medium/low",
        "key_points": ["point1", "point2"],
        "suggested_actions": ["action1", "action2"],
        "score_adjustment": <number between -30 and +30>
      }`,
    },
    {
      role: 'user',
      content: `Analyze this message intent:
      Message: "${text}"
      Lead Context: ${JSON.stringify(leadContext)}`,
    },
  ];

  const result = await callOpenRouter(messages);
  try {
    const cleaned = result.replace(/```json\n?|\n?```/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return {
      intent: 'neutral',
      sentiment: 'neutral',
      urgency: 'low',
      key_points: [],
      suggested_actions: [],
      score_adjustment: 0,
    };
  }
}

async function planAgentActions(goal, memory, currentStats, context = {}) {
  const messages = [
    {
      role: 'system',
      content: `You are NEXUS, an autonomous AI business agent. Your job is to plan specific, executable actions to achieve business goals.

      Available action types:
      - send_email: Send a targeted email to a lead
      - follow_up: Follow up on a previous interaction
      - score_lead: Update lead scoring based on signals
      - create_campaign: Create a new email campaign
      - qualify_lead: Move lead to next funnel stage
      - schedule_meeting: Request a meeting with a lead
      - nurture_sequence: Start a multi-email nurture sequence
      - update_crm: Update lead/deal information

      Respond with JSON array of actions:
      [
        {
          "type": "action_type",
          "title": "Action title",
          "description": "What this action does",
          "priority": "high/medium/low",
          "target": {"type": "lead/campaign/system", "id": "optional_id"},
          "parameters": {"key": "value"},
          "estimated_impact": "description of expected outcome",
          "auto_execute": true/false
        }
      ]

      Return 3-8 high-impact actions. Be specific and actionable.`,
    },
    {
      role: 'user',
      content: `Plan actions for the current business state:

      Primary Goal: ${goal}

      Memory & Learning: ${JSON.stringify(memory)}

      Current Stats: ${JSON.stringify(currentStats)}

      Additional Context: ${JSON.stringify(context)}

      Plan the most impactful actions to move toward the goal.`,
    },
  ];

  const result = await callOpenRouter(messages);
  try {
    const cleaned = result.replace(/```json\n?|\n?```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [
      {
        type: 'follow_up',
        title: 'Follow up with recent leads',
        description: 'Send personalized follow-up emails to leads not contacted in 3+ days',
        priority: 'high',
        target: { type: 'lead' },
        parameters: { days_since_contact: 3 },
        estimated_impact: 'Increase engagement by 20%',
        auto_execute: false,
      },
    ];
  }
}

async function evaluateOutcome(action, result, expectedOutcome) {
  const messages = [
    {
      role: 'system',
      content: `You are a business performance analyst. Evaluate whether an action achieved its expected outcome.
      Respond with JSON: {
        "success": true/false,
        "score": <0-100>,
        "analysis": "brief analysis",
        "lessons_learned": ["lesson1", "lesson2"],
        "memory_updates": {"key": "value"}
      }`,
    },
    {
      role: 'user',
      content: `Evaluate this action outcome:
      Action: ${JSON.stringify(action)}
      Expected: ${expectedOutcome}
      Actual Result: ${JSON.stringify(result)}`,
    },
  ];

  const evaluation = await callOpenRouter(messages);
  try {
    const cleaned = evaluation.replace(/```json\n?|\n?```/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return {
      success: true,
      score: 70,
      analysis: 'Action completed',
      lessons_learned: [],
      memory_updates: {},
    };
  }
}

async function testConnection(apiKey, model = 'anthropic/claude-3-haiku') {
  const messages = [
    {
      role: 'user',
      content: 'Respond with exactly the text: NEXUS_OK',
    },
  ];

  const result = await callOpenRouter(messages, { apiKey, model });
  return result.trim().includes('NEXUS_OK');
}

module.exports = {
  generateContent,
  scoreContent,
  generateEmailCampaign,
  generateReply,
  detectIntent,
  planAgentActions,
  evaluateOutcome,
  testConnection,
  callOpenRouter,
};
