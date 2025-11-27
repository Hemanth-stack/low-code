import { NextRequest, NextResponse } from "next/server";
import { conversationManager } from "@/lib/enterprise-memory";

/**
 * Enterprise Chat History API
 * 
 * GET /api/chat/[id]/history - Retrieve conversation history
 * DELETE /api/chat/[id]/clear - Clear conversation
 */

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const appId = (await params).id;
    
    if (!appId) {
      return NextResponse.json({ error: "App ID is required" }, { status: 400 });
    }

    // Initialize session and get history
    await conversationManager.initializeSession(appId);
    const messages = await conversationManager.getConversationHistory(appId);

    return NextResponse.json({
      success: true,
      messages: messages.map(msg => ({
        id: msg.id,
        role: msg.role,
        content: typeof msg.content === 'object' 
          ? msg.content.parts?.map((p: any) => p.text || p).join('\n') || JSON.stringify(msg.content)
          : msg.content || '',
        timestamp: msg.createdAt || new Date(),
        metadata: msg.metadata || {},
      })),
      count: messages.length,
    });
    
  } catch (error) {
    console.error("Failed to retrieve chat history:", error);
    return NextResponse.json(
      { error: "Failed to retrieve conversation history" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const appId = (await params).id;
    
    if (!appId) {
      return NextResponse.json({ error: "App ID is required" }, { status: 400 });
    }

    await conversationManager.clearConversation(appId);

    return NextResponse.json({
      success: true,
      message: "Conversation cleared successfully",
    });
    
  } catch (error) {
    console.error("Failed to clear conversation:", error);
    return NextResponse.json(
      { error: "Failed to clear conversation" },
      { status: 500 }
    );
  }
}
