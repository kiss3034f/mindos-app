// Optional user-supplied AI client (Gemini / OpenAI) for enhanced Chavruta questioning.
// Privacy-First: only sends anonymized problem text + learner reasoning; never sends personal profile data.

export interface ChavrutaAiRequest {
  provider: 'gemini' | 'openai';
  apiKey: string;
  problemText: string;
  learnerReasoning: string;
  feynmanExplanation: string;
}

export async function askChavrutaAi(req: ChavrutaAiRequest): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  const key = req.apiKey.trim();
  if (!key) return { ok: false, error: 'Chưa nhập API Key trong mục Cài đặt.' };

  const systemPrompt =
    'Bạn là bạn học Chavruta theo phương pháp Socrates & Feynman. KHÔNG giải bài hộ. Hãy đọc đề bài và phần giải thích của người học (đã ẩn danh), rồi trả về đúng 3 mục ngắn bằng tiếng Việt: (1) Điểm hợp lý trong suy luận, (2) 1 lỗ hổng hoặc giả định cần kiểm tra lại, (3) 2 câu hỏi phản biện ngược ("Nếu đổi… thì sao?").';
  const userPrompt = `Đề bài:\n${req.problemText}\n\nSuy luận của người học:\n${req.learnerReasoning}\n\nGiải thích Feynman:\n${req.feynmanExplanation}`;

  try {
    if (req.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        }),
      });
      if (!res.ok) return { ok: false, error: `Gemini API trả về mã ${res.status}. Kiểm tra lại API Key.` };
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return { ok: false, error: 'Không nhận được nội dung phản hồi từ Gemini.' };
      return { ok: true, reply: text };
    } else {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.4,
        }),
      });
      if (!res.ok) return { ok: false, error: `OpenAI API trả về mã ${res.status}. Kiểm tra lại API Key.` };
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (!text) return { ok: false, error: 'Không nhận được nội dung phản hồi từ OpenAI.' };
      return { ok: true, reply: text };
    }
  } catch (err) {
    return { ok: false, error: `Lỗi kết nối API: ${err instanceof Error ? err.message : 'Không rõ'}` };
  }
}
