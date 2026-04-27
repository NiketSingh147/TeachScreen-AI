"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatDuration, getRecommendationColor } from "@/lib/utils";
import { Users, TrendingUp, CheckCircle, XCircle, Search, Download, Loader2 } from "lucide-react";

export default function AdminDashboard() {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    fetchCandidates();
  }, [filter]);

  async function fetchCandidates() {
    setLoading(true);
    const params = new URLSearchParams();
    if (filter) params.set("recommendation", filter);
    if (search) params.set("search", search);

    const res = await fetch(`/api/admin/candidates?${params}`);
    const data = await res.json();
    setCandidates(data.candidates || []);
    setStats(data.stats || {});
    setLoading(false);
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCandidates();
  };

  const exportCSV = () => {
    const headers = ["Name", "Email", "Phone", "City", "Date", "Score", "Recommendation", "Status"];
    const rows = candidates.map((c) => {
      const assessment = Array.isArray(c.assessment) ? c.assessment[0] : c.assessment;
      return [
        c.candidate?.name,
        c.candidate?.email,
        c.candidate?.phone,
        c.candidate?.city,
        new Date(c.created_at).toLocaleDateString(),
        assessment?.overall_score || "N/A",
        assessment?.recommendation || "Pending",
        c.status,
      ];
    });

    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "candidates.csv";
    a.click();
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold text-primary">Admin Dashboard</h1>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Users className="h-8 w-8 text-primary" />
                <div>
                  <p className="text-2xl font-bold">{stats.total || 0}</p>
                  <p className="text-sm text-gray-500">Total Candidates</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <CheckCircle className="h-8 w-8 text-green-500" />
                <div>
                  <p className="text-2xl font-bold">{stats.advanced || 0}</p>
                  <p className="text-sm text-gray-500">Advanced</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <XCircle className="h-8 w-8 text-red-500" />
                <div>
                  <p className="text-2xl font-bold">{stats.rejected || 0}</p>
                  <p className="text-sm text-gray-500">Rejected</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <TrendingUp className="h-8 w-8 text-accent" />
                <div>
                  <p className="text-2xl font-bold">{stats.avgScore?.toFixed(1) || "0"}</p>
                  <p className="text-sm text-gray-500">Avg Score</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-wrap gap-4 items-center">
              <form onSubmit={handleSearch} className="flex gap-2 flex-1 min-w-[200px]">
                <Input
                  placeholder="Search by name or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Button type="submit" variant="outline">
                  <Search className="h-4 w-4" />
                </Button>
              </form>
              <div className="flex gap-2">
                <Button
                  variant={filter === "" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilter("")}
                >
                  All
                </Button>
                <Button
                  variant={filter === "ADVANCE" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilter("ADVANCE")}
                >
                  Advanced
                </Button>
                <Button
                  variant={filter === "HOLD" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilter("HOLD")}
                >
                  Hold
                </Button>
                <Button
                  variant={filter === "REJECT" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilter("REJECT")}
                >
                  Rejected
                </Button>
              </div>
              <Button variant="outline" onClick={exportCSV}>
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Candidates Table */}
        <Card>
          <CardHeader>
            <CardTitle>Candidates</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : candidates.length === 0 ? (
              <p className="text-center text-gray-500 py-8">No candidates found</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-2">Name</th>
                      <th className="text-left py-3 px-2">Email</th>
                      <th className="text-left py-3 px-2">Date</th>
                      <th className="text-left py-3 px-2">Duration</th>
                      <th className="text-left py-3 px-2">Score</th>
                      <th className="text-left py-3 px-2">Status</th>
                      <th className="text-left py-3 px-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((c) => {
                      const assessment = Array.isArray(c.assessment) ? c.assessment[0] : c.assessment;
                      return (
                        <tr key={c.id} className="border-b hover:bg-gray-50">
                          <td className="py-3 px-2 font-medium">{c.candidate?.name}</td>
                          <td className="py-3 px-2 text-gray-600">{c.candidate?.email}</td>
                          <td className="py-3 px-2 text-gray-600">
                            {new Date(c.created_at).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-2 text-gray-600">
                            {c.duration_seconds ? formatDuration(c.duration_seconds) : "-"}
                          </td>
                          <td className="py-3 px-2">
                            {assessment?.overall_score ? (
                              <span className="font-semibold">{assessment.overall_score.toFixed(1)}</span>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td className="py-3 px-2">
                            {assessment?.recommendation ? (
                              <Badge
                                variant={
                                  assessment.recommendation === "ADVANCE" ? "success" :
                                  assessment.recommendation === "HOLD" ? "warning" : "danger"
                                }
                              >
                                {assessment.recommendation}
                              </Badge>
                            ) : (
                              <Badge variant="secondary">{c.status}</Badge>
                            )}
                          </td>
                          <td className="py-3 px-2">
                            <Link href={`/admin/candidates/${c.id}`}>
                              <Button variant="ghost" size="sm">View</Button>
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
