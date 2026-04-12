import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import OpenAI from "openai";
import { classificationResultSchema, insertResellItemSchema, basketballParseResultSchema } from "@shared/schema";
import { supabase } from "./supabase";
import express from "express";
import multer from "multer";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  ...(process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
    ? { baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL }
    : {}),
});

const USD_TO_KRW = 1350;

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/uploads/supabase", async (req, res) => {
    try {
      const { name, contentType, base64Data } = req.body;
      if (!base64Data) return res.status(400).json({ error: "No data provided" });

      const buffer = Buffer.from(base64Data, 'base64');
      const fileName = `${Date.now()}-${name}`;
      
      const { data, error } = await supabase.storage
        .from('images')
        .upload(fileName, buffer, {
          contentType,
          upsert: true
        });

      if (error) throw error;

      const { data: { publicUrl } } = supabase.storage
        .from('images')
        .getPublicUrl(fileName);

      res.json({ uploadURL: publicUrl, publicUrl });
    } catch (error) {
      console.error("Supabase upload error:", error);
      res.status(500).json({ error: "Failed to upload to Supabase" });
    }
  });

  app.get("/api/memos", async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('memos')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const memos = (data || []).map((item: any) => ({
        id: item.id,
        createdAt: item.created_at,
        title: item.title,
        content: item.content,
        imageUrl: item.image_url,
        status: item.status || "pending",
      }));
      
      res.json(memos);
    } catch (error) {
      console.error("Error fetching memos:", error);
      res.status(500).json({ 
        error: "Failed to fetch memos",
        details: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post("/api/memos", async (req, res) => {
    try {
      const { title, content, imageUrl, status } = req.body;
      
      const { data, error } = await supabase.from('memos').insert([
        {
          title,
          content,
          image_url: imageUrl,
          status: status || "pending",
        }
      ]).select().single();

      if (error) throw error;

      const memo = {
        id: data.id,
        createdAt: data.created_at,
        title: data.title,
        content: data.content,
        imageUrl: data.image_url,
        status: data.status,
      };

      res.json(memo);
    } catch (error) {
      console.error("Error creating memo:", error);
      res.status(500).json({ 
        error: "Failed to create memo",
        details: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.patch("/api/memos/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const updateData: any = {};
      
      if (req.body.title !== undefined) updateData.title = req.body.title;
      if (req.body.content !== undefined) updateData.content = req.body.content;
      if (req.body.imageUrl !== undefined) updateData.image_url = req.body.imageUrl;
      if (req.body.status !== undefined) updateData.status = req.body.status;

      const { data, error } = await supabase
        .from('memos')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Memo not found" });

      const memo = {
        id: data.id,
        createdAt: data.created_at,
        title: data.title,
        content: data.content,
        imageUrl: data.image_url,
        status: data.status,
      };

      res.json(memo);
    } catch (error) {
      console.error("Error updating memo:", error);
      res.status(500).json({ 
        error: "Failed to update memo",
        details: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.patch("/api/memos/:id/status", async (req, res) => {
    try {
      const id = req.params.id;
      const { status } = req.body;

      if (!status || !["pending", "done"].includes(status)) {
        return res.status(400).json({ error: "Invalid status" });
      }

      const { data, error } = await supabase
        .from('memos')
        .update({ status })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Memo not found" });

      const memo = {
        id: data.id,
        createdAt: data.created_at,
        title: data.title,
        content: data.content,
        imageUrl: data.image_url,
        status: data.status,
      };

      res.json(memo);
    } catch (error) {
      console.error("Error updating memo status:", error);
      res.status(500).json({ 
        error: "Failed to update memo status",
        details: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.delete("/api/memos/:id", async (req, res) => {
    try {
      const id = req.params.id;
      
      const { error } = await supabase
        .from('memos')
        .delete()
        .eq('id', id);

      if (error) throw error;

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting memo:", error);
      res.status(500).json({ 
        error: "Failed to delete memo",
        details: error instanceof Error ? error.message : String(error),
      });
    }
  });

  return httpServer;
}
