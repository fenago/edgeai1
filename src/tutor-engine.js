import { pipeline, env } from "@huggingface/transformers";
import { VectorStore } from "tinkerbird";

// Configure transformers.js for browser
env.allowLocalModels = false;
env.useBrowserCache = true;

let embeddingPipeline = null;
let textGenerationPipeline = null;
let vectorDB = null;
// Store metadata separately since TinkerBird only stores id + vector
const metadataStore = new Map();

export async function initializeEngine(onProgress) {
  console.log("Initializing vector store...");

  // Create VectorStore using the static factory method
  vectorDB = await VectorStore.create({
    collectionName: "educational-content",
    M: 16,
    efConstruction: 200
  });

  console.log("Loading embedding model...");

  // Load embedding pipeline
  embeddingPipeline = await pipeline(
    "feature-extraction",
    "Xenova/all-MiniLM-L6-v2",
    {
      progress_callback: onProgress,
      dtype: "fp32"
    }
  );

  console.log("Loading text generation model (SmolLM2-135M)...");

  // Load text generation pipeline - using the model from the article
  textGenerationPipeline = await pipeline(
    "text-generation",
    "HuggingFaceTB/SmolLM2-135M-Instruct",
    {
      progress_callback: onProgress,
      dtype: "q4"  // Use quantized version for faster loading
    }
  );

  console.log("AI Tutor Engine initialized locally");
  return { vectorDB };
}

async function getEmbedding(text) {
  const output = await embeddingPipeline(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

export async function addEducationalContent(contents) {
  const vectors = [];

  for (const content of contents) {
    const embedding = await getEmbedding(content.text);

    // Store metadata separately
    metadataStore.set(content.id, {
      subject: content.subject,
      topic: content.topic,
      gradeLevel: content.gradeLevel,
      text: content.text
    });

    vectors.push({
      id: content.id,
      vector: embedding
    });
  }

  // Build the index with all vectors
  await vectorDB.buildIndex(vectors);
  await vectorDB.saveIndex();
  console.log(`Added ${vectors.length} documents to local knowledge base`);
}

export async function findRelevantContent(query, options = {}) {
  const queryEmbedding = await getEmbedding(query);

  const results = vectorDB.query(queryEmbedding, options.topK || 3);

  return results.map(result => {
    const metadata = metadataStore.get(result.id);
    return {
      text: metadata?.text || "",
      subject: metadata?.subject || "",
      topic: metadata?.topic || "",
      relevanceScore: result.score
    };
  });
}

export async function generateTutorResponse(studentQuestion, relevantContent) {
  const contextText = relevantContent
    .map(doc => doc.text)
    .join("\n\n");

  // Format for SmolLM2-Instruct model
  const messages = [
    {
      role: "system",
      content: "You are a helpful educational tutor. Answer questions clearly and simply using the provided context."
    },
    {
      role: "user",
      content: `Context:\n${contextText}\n\nQuestion: ${studentQuestion}`
    }
  ];

  const result = await textGenerationPipeline(messages, {
    max_new_tokens: 200,
    temperature: 0.7,
    do_sample: true,
    return_full_text: false
  });

  // Chat models return different formats - handle all cases
  const generated = result[0].generated_text;

  // If it's a string, return directly
  if (typeof generated === 'string') {
    return generated.trim();
  }

  // If it's an array of messages, get the last assistant message
  if (Array.isArray(generated)) {
    const assistantMsg = generated.filter(m => m.role === 'assistant').pop();
    if (assistantMsg?.content) {
      return assistantMsg.content.trim();
    }
  }

  // If it's a single message object
  if (generated.content) {
    return generated.content.trim();
  }

  return String(generated).trim();
}

export async function askTutor(question, options = {}) {
  const relevantDocs = await findRelevantContent(question, {
    topK: 3
  });

  if (relevantDocs.length === 0) {
    return {
      response: "I could not find relevant information to answer that question. Could you try rephrasing it?",
      sources: []
    };
  }

  const response = await generateTutorResponse(question, relevantDocs);

  return {
    response: response,
    sources: relevantDocs.map(doc => ({
      topic: doc.topic,
      subject: doc.subject
    }))
  };
}
