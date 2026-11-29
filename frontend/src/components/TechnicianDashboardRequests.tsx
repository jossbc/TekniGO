import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { errorMessage } from "../lib/api";
import { listTechnicianDashboardRequests, type TechnicianDirectRequest } from "../lib/directRequests";
import TechnicianIncomingRequestsCard from "./TechnicianIncomingRequestsCard";
import TechnicianActiveJobsCard from "./TechnicianActiveJobsCard";

export type TechnicianDashboardListProps = {
  requests: TechnicianDirectRequest[];
  loading: boolean;
  loadError: string;
  retry: () => void;
};

export default function TechnicianDashboardRequests({ user }: { user: User }) {
  const [requests, setRequests] = useState<TechnicianDirectRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    listTechnicianDashboardRequests(user)
      .then(data => { if (active) setRequests(Array.isArray(data) ? data : []); })
      .catch(error => { if (active) setLoadError(errorMessage(error)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user, attempt]);

  const list = { requests, loading, loadError, retry: () => setAttempt(value => value + 1) };

  return <>
    <TechnicianIncomingRequestsCard {...list} user={user} onDecision={updated => {
      setRequests(previous => previous.map(row => row.id === updated.id ? { ...row, ...updated } : row));
    }} />
    <TechnicianActiveJobsCard {...list} />
  </>;
}
