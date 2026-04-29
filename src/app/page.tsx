"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Mic, Clock, MessageSquare, CheckCircle, Sparkles, ArrowRight } from "lucide-react";

export default function LandingPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    city: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({
    name: "",
    email: "",
    phone: "",
  });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const validateField = (field: "name" | "email" | "phone", value: string) => {
    if (field === "name") {
      if (value.trim().length < 4) return "Name must be at least 4 characters";
      return "";
    }
    if (field === "phone") {
      if (!/^[0-9]{10}$/.test(value.trim())) return "Enter a valid 10-digit phone number";
      return "";
    }
    if (field === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return "Enter a valid email address";
      return "";
    }
    return "";
  };

  const getValidationErrors = (data: typeof formData) => ({
    name: validateField("name", data.name),
    email: validateField("email", data.email),
    phone: validateField("phone", data.phone),
  });

  const handleFieldChange = (field: keyof typeof formData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field === "name" || field === "email" || field === "phone") {
      setFieldErrors((prev) => ({
        ...prev,
        [field]: validateField(field, value),
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setError("");

    const nextErrors = getValidationErrors(formData);
    setFieldErrors(nextErrors);
    if (nextErrors.name || nextErrors.email || nextErrors.phone) {
      const firstInvalid = nextErrors.name ? "name" : nextErrors.email ? "email" : "phone";
      const firstInvalidInput = document.getElementById(firstInvalid);
      firstInvalidInput?.focus();
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          name: formData.name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim(),
          city: formData.city.trim(),
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to create session");
      }

      const { sessionId } = await res.json();
      router.push(`/interview/${sessionId}`);
    } catch (err) {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  const features = [
    {
      icon: Clock,
      title: "10 Minutes",
      description: "Quick and focused. Find a quiet spot with good internet.",
      iconClassName: "bg-blue-100 text-blue-600",
    },
    {
      icon: Mic,
      title: "Voice Conversation",
      description: "Speak naturally - just like a real conversation.",
      iconClassName: "bg-purple-100 text-purple-600",
    },
    {
      icon: MessageSquare,
      title: "Be Yourself",
      description: "We want to know the real you. No trick questions.",
      iconClassName: "bg-yellow-100 text-yellow-600",
    },
    {
      icon: CheckCircle,
      title: "Quick Response",
      description: "Hear back from us within 2 business days.",
      iconClassName: "bg-green-100 text-green-600",
    },
  ];

  return (
    <main className="min-h-screen bg-gradient-to-br from-white via-purple-50 to-slate-100 overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-slate-200/60 rounded-full blur-3xl animate-float" />
        <div
          className="absolute bottom-20 right-10 w-96 h-96 bg-purple-200/50 rounded-full blur-3xl animate-float"
          style={{ animationDelay: "1s" }}
        />
        <div
          className="absolute top-1/2 left-1/2 w-64 h-64 bg-slate-300/40 rounded-full blur-3xl animate-float"
          style={{ animationDelay: "2s" }}
        />
      </div>

      <div className="relative container mx-auto px-4 py-12 max-w-6xl">
        <div className={`text-center mb-16 ${mounted ? "animate-fade-in-up" : "opacity-0"}`}>
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full text-primary text-sm font-medium mb-6">
            <Sparkles className="h-4 w-4" />
            AI-Powered Interview
          </div>
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            <span className="bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
              Cuemath
            </span>
            <br />
            <span className="text-foreground">Tutor Screening</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ready to inspire young minds? Let&apos;s have a quick chat to get to know you better.
            Just be yourself - we&apos;re excited to meet you!
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12 items-start">
          <div className={`space-y-4 ${mounted ? "animate-fade-in-up stagger-1" : "opacity-0"}`}>
            <h2 className="text-2xl font-semibold text-foreground mb-6">What to expect</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {features.map((feature, index) => (
                <Card
                  key={feature.title}
                  className={`group hover:shadow-lg transition-all duration-300 hover:-translate-y-1 ${
                    mounted ? "animate-fade-in-up" : "opacity-0"
                  }`}
                  style={{ animationDelay: `${(index + 1) * 0.1}s` }}
                >
                  <CardContent className="p-5">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${feature.iconClassName} group-hover:scale-110 transition-transform`}>
                      <feature.icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-semibold text-foreground mb-1">{feature.title}</h3>
                    <p className="text-sm text-muted-foreground">{feature.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="mt-6 bg-gradient-to-br from-primary/10 to-accent/10 border-primary/20">
              <CardContent className="p-6">
                <p className="text-foreground italic mb-3">
                  "The interview felt like a genuine conversation. I could really express my passion for teaching!"
                </p>
                <p className="text-sm text-muted-foreground">- Recent Cuemath Tutor</p>
              </CardContent>
            </Card>
          </div>

          <div className={`${mounted ? "animate-fade-in-up stagger-2" : "opacity-0"}`}>
            <Card className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
              <CardHeader className="pb-4 px-0 pt-0">
                <CardTitle className="text-2xl">Let&apos;s get started</CardTitle>
                <CardDescription>
                  Enter your details and we&apos;ll begin the interview
                </CardDescription>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name</Label>
                    <Input
                      id="name"
                      placeholder="Enter your full name"
                      value={formData.name}
                      onChange={(e) => handleFieldChange("name", e.target.value)}
                      required
                      className={`w-full border border-gray-300 rounded-lg px-3 py-2 h-12 bg-background focus:ring-2 focus:ring-purple-500 outline-none ${
                        fieldErrors.name ? "border-red-500 focus:ring-red-500 focus-visible:ring-red-500" : ""
                      }`}
                    />
                    {fieldErrors.name && <p className="text-red-500 text-sm mt-1">{fieldErrors.name}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="your@email.com"
                      value={formData.email}
                      onChange={(e) => handleFieldChange("email", e.target.value)}
                      required
                      className={`w-full border border-gray-300 rounded-lg px-3 py-2 h-12 bg-background focus:ring-2 focus:ring-purple-500 outline-none ${
                        fieldErrors.email ? "border-red-500 focus:ring-red-500 focus-visible:ring-red-500" : ""
                      }`}
                    />
                    {fieldErrors.email && <p className="text-red-500 text-sm mt-1">{fieldErrors.email}</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone</Label>
                      <Input
                        id="phone"
                        type="tel"
                        placeholder="9876543210"
                        value={formData.phone}
                        onChange={(e) => handleFieldChange("phone", e.target.value)}
                        required
                        className={`w-full border border-gray-300 rounded-lg px-3 py-2 h-12 bg-background focus:ring-2 focus:ring-purple-500 outline-none ${
                          fieldErrors.phone ? "border-red-500 focus:ring-red-500 focus-visible:ring-red-500" : ""
                        }`}
                      />
                      {fieldErrors.phone && <p className="text-red-500 text-sm mt-1">{fieldErrors.phone}</p>}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="city">City</Label>
                      <Input
                        id="city"
                        placeholder="Your city"
                        value={formData.city}
                        onChange={(e) => handleFieldChange("city", e.target.value)}
                        required
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 h-12 bg-background focus:ring-2 focus:ring-purple-500 outline-none"
                      />
                    </div>
                  </div>

                  {error && (
                    <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg">
                      <p className="text-sm text-destructive">{error}</p>
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white font-semibold py-3 rounded-xl shadow-md transition-all duration-200 hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed h-14 text-lg group"
                    disabled={loading}
                  >
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Setting up...
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        Start Interview
                        <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
                      </span>
                    )}
                  </Button>

                  <p className="text-xs text-center text-muted-foreground mt-4">
                    By starting, you agree to our interview recording policy.
                    Your responses and basic speech-delivery signals (such as pacing and pauses) help us find the best tutors for our students.
                  </p>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}
