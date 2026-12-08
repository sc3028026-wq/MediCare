import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/clerk-react";
import {
  Users,
  UserRoundCheck,
  CalendarRange,
  BadgeIndianRupee,
  CheckCircle,
  XCircle,
  Search,
  RefreshCw,
} from "lucide-react";

import { dashboardStyles as s } from "../assets/dummyStyles";

const API_BASE = "https://medicare-backend-6h1y.onrender.com";
const DOCTORS_API = `${API_BASE}/api/doctors?limit=200`;
const PATIENT_COUNT_API = `${API_BASE}/api/appointments/patients/count`;

const safeNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

function normalizeDoctor(doc, index) {
  const id = String(doc._id ?? doc.id ?? `doctor-${index}`);

  const name =
    doc.name ||
    doc.fullName ||
    `${doc.firstName || ""} ${doc.lastName || ""}`.trim() ||
    "Unknown Doctor";

  const specialization =
    doc.specialization ||
    doc.speciality ||
    (Array.isArray(doc.specializations)
      ? doc.specializations.join(", ")
      : "") ||
    "General";

  const fee = safeNumber(
    doc.fee ??
      doc.fees ??
      doc.consultationFee ??
      doc.consultation_fee
  );

  const image =
    doc.imageUrl ||
    doc.image ||
    doc.avatar ||
    `https://i.pravatar.cc/150?u=${encodeURIComponent(id)}`;

  const appointments = {
    total: safeNumber(
      doc.appointments?.total ??
        doc.totalAppointments ??
        doc.appointmentsTotal
    ),
    completed: safeNumber(
      doc.appointments?.completed ??
        doc.completedAppointments ??
        doc.appointmentsCompleted
    ),
    canceled: safeNumber(
      doc.appointments?.canceled ??
        doc.canceledAppointments ??
        doc.appointmentsCanceled
    ),
  };

  const earnings =
    doc.earnings != null
      ? safeNumber(doc.earnings)
      : doc.revenue != null
        ? safeNumber(doc.revenue)
        : fee * appointments.completed;

  return {
    id,
    name,
    specialization,
    fee,
    image,
    appointments,
    earnings,
  };
}

async function apiRequest(url, getToken) {
  let token;

  try {
    token = await getToken();
  } catch (error) {
    throw new Error(
      `Unable to get Clerk authentication token: ${
        error.message || "Please sign in again."
      }`
    );
  }

  if (!token) {
    throw new Error(
      "Clerk session token missing. Please sign out and sign in again."
    );
  }

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  const contentType = response.headers.get("content-type") || "";
  const rawBody = await response.text();

  let body;

  if (contentType.includes("application/json")) {
    try {
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      throw new Error(
        `Invalid JSON response from ${url}. Response: ${rawBody.slice(0, 200)}`
      );
    }
  } else {
    const preview = rawBody.slice(0, 200).trim();

    console.error("Non-JSON API response:", {
      url,
      status: response.status,
      contentType,
      response: preview,
    });

    if (preview === "API WORKING") {
      throw new Error(
        `The API returned "API WORKING" for ${url}. The request is not reaching the expected JSON controller. Check the backend route and server port.`
      );
    }

    throw new Error(
      `Expected JSON but received ${contentType || "unknown content type"} (HTTP ${response.status}). Response: ${preview || "Empty response"}`
    );
  }

  if (!response.ok) {
    throw new Error(
      body?.message ||
        body?.error ||
        `HTTP ${response.status}: Request failed`
    );
  }

  if (body?.success === false) {
    throw new Error(body.message || "API request failed.");
  }

  return body;
}

function extractDoctors(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.doctors)) return body.doctors;
  if (Array.isArray(body?.appointments)) return body.appointments;
  if (Array.isArray(body?.items)) return body.items;
  if (Array.isArray(body?.data?.doctors)) return body.data.doctors;

  return [];
}

function extractPatientCount(body) {
  const candidates = [
    body?.totalUsers,
    body?.count,
    body?.totalPatients,
    body?.data?.totalUsers,
    body?.data?.count,
    body?.data?.totalPatients,
    typeof body?.data === "number" ? body.data : undefined,
  ];

  const value = candidates.find(
    (item) => item !== undefined && item !== null
  );

  if (
    value === undefined ||
    typeof value === "object" ||
    typeof value === "boolean" ||
    value === ""
  ) {
    throw new Error(
      "Patient count API did not return a valid count. Expected totalUsers or count."
    );
  }

  const count = Number(value);

  if (!Number.isFinite(count) || count < 0) {
    throw new Error("Invalid patient count received from backend.");
  }

  return count;
}

const DashboardPage = () => {
  const { getToken, isLoaded, isSignedIn } = useAuth();

  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [patientCount, setPatientCount] = useState(null);
  const [patientCountLoading, setPatientCountLoading] = useState(true);
  const [patientCountError, setPatientCountError] = useState("");

  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!isLoaded) return;

    let cancelled = false;

    async function loadDoctors() {
      setLoading(true);
      setError("");

      try {
        const body = await apiRequest(DOCTORS_API, getToken);
        const list = extractDoctors(body);

        if (!cancelled) {
          setDoctors(
            list.map((doctor, index) =>
              normalizeDoctor(doctor, index)
            )
          );
        }
      } catch (err) {
        console.error("Doctors API error:", err);

        if (!cancelled) {
          setDoctors([]);
          setError(err.message || "Failed to load doctors.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    async function loadPatientCount() {
      setPatientCountLoading(true);
      setPatientCountError("");

      try {
        const body = await apiRequest(PATIENT_COUNT_API, getToken);
        const count = extractPatientCount(body);

        if (!cancelled) {
          setPatientCount(count);
        }
      } catch (err) {
        console.error("Patient count API error:", err);

        if (!cancelled) {
          setPatientCount(null);
          setPatientCountError(
            err.message || "Failed to load registered patient count."
          );
        }
      } finally {
        if (!cancelled) setPatientCountLoading(false);
      }
    }

    if (!isSignedIn) {
      setDoctors([]);
      setPatientCount(null);
      setError("Please sign in to load dashboard data.");
      setPatientCountError("Please sign in to load patient count.");
      setLoading(false);
      setPatientCountLoading(false);

      return () => {
        cancelled = true;
      };
    }

    loadDoctors();
    loadPatientCount();

    return () => {
      cancelled = true;
    };
  }, [getToken, isLoaded, isSignedIn, refreshKey]);

  const totals = useMemo(
    () =>
      doctors.reduce(
        (result, doctor) => {
          result.totalAppointments += doctor.appointments.total;
          result.totalEarnings += doctor.earnings;
          result.completed += doctor.appointments.completed;
          result.canceled += doctor.appointments.canceled;
          return result;
        },
        {
          totalDoctors: doctors.length,
          totalAppointments: 0,
          totalEarnings: 0,
          completed: 0,
          canceled: 0,
        }
      ),
    [doctors]
  );

  const filteredDoctors = useMemo(() => {
    const term = query.trim().toLowerCase();

    if (!term) return doctors;

    return doctors.filter(
      (doctor) =>
        doctor.name.toLowerCase().includes(term) ||
        doctor.specialization.toLowerCase().includes(term) ||
        String(doctor.fee).includes(term)
    );
  }, [doctors, query]);

  const INITIAL_COUNT = 8;

  const visibleDoctors = showAll
    ? filteredDoctors
    : filteredDoctors.slice(0, INITIAL_COUNT);

  const handleRefresh = () => {
    setRefreshKey((previous) => previous + 1);
  };

  if (!isLoaded) {
    return (
      <div className={s.pageContainer}>
        <div className="flex min-h-64 items-center justify-center text-gray-600">
          Loading authentication...
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className={s.pageContainer}>
        <div className="mx-auto max-w-3xl rounded-xl bg-white p-8 text-center shadow-sm">
          <h2 className="text-xl font-bold text-gray-800">
            Sign in required
          </h2>
          <p className="mt-2 text-gray-600">
            Please sign in to view dashboard information.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={s.pageContainer}>
      <div className={s.maxWidthContainer}>
        <div className={s.headerContainer}>
          <div>
            <h1 className={s.headerTitle}>DASHBOARD</h1>
            <p className={s.headerSubtitle}>
              Overview of doctors and appointments
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || patientCountLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              size={17}
              className={
                loading || patientCountLoading ? "animate-spin" : ""
              }
            />
            Refresh
          </button>
        </div>

        <div className={s.statsGrid}>
          <StatCard
            icon={<Users className="h-6 w-6" />}
            label="Total Doctors"
            value={loading ? "Loading..." : totals.totalDoctors}
          />

          <StatCard
            icon={<UserRoundCheck className="h-6 w-6" />}
            label="Registered Patients"
            value={
              patientCountLoading
                ? "Loading..."
                : patientCount ?? "Unavailable"
            }
          />

          <StatCard
            icon={<CalendarRange className="h-6 w-6" />}
            label="Total Appointments"
            value={loading ? "Loading..." : totals.totalAppointments}
          />

          <StatCard
            icon={<BadgeIndianRupee className="h-6 w-6" />}
            label="Total Earnings"
            value={
              loading
                ? "Loading..."
                : `₹ ${totals.totalEarnings.toLocaleString("en-IN")}`
            }
          />

          <StatCard
            icon={<CheckCircle className="h-6 w-6" />}
            label="Completed"
            value={loading ? "Loading..." : totals.completed}
          />

          <StatCard
            icon={<XCircle className="h-6 w-6" />}
            label="Canceled"
            value={loading ? "Loading..." : totals.canceled}
          />
        </div>

        {patientCountError && (
          <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <p className="font-semibold">
              Registered patient count could not be loaded.
            </p>
            <p className="mt-1 break-words">{patientCountError}</p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-2 rounded-md bg-amber-100 px-3 py-1 font-medium hover:bg-amber-200"
            >
              Try again
            </button>
          </div>
        )}

        <div className="mb-6">
          <label className={s.searchLabel} htmlFor="doctor-search">
            Search Doctors
          </label>

          <div className={s.searchContainer}>
            <div className={s.searchInputContainer}>
              <input
                id="doctor-search"
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setShowAll(false);
                }}
                className={s.searchInput}
                placeholder="Search name, specialization, or fee"
              />
              <Search className={s.searchIcon} />
            </div>

            <button
              type="button"
              onClick={() => {
                setQuery("");
                setShowAll(false);
              }}
              className={`${s.clearButton} ${s.cursorPointer}`}
            >
              Clear
            </button>
          </div>
        </div>

        <div className={s.tableContainer}>
          <div className={s.tableHeader}>
            <h2 className={s.tableTitle}>Doctors</h2>
            <p className={s.tableCount}>
              {loading
                ? "Loading..."
                : `Showing ${visibleDoctors.length} of ${filteredDoctors.length}`}
            </p>
          </div>

          {error && (
            <div className={s.errorContainer}>
              <p>Error loading doctors: {error}</p>
              <button
                type="button"
                onClick={handleRefresh}
                className="mt-2 rounded-md bg-red-100 px-3 py-1 font-medium text-red-800 hover:bg-red-200"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && filteredDoctors.length === 0 && (
            <div className="px-6 py-8 text-center text-gray-500">
              {query
                ? "No doctors found matching your search."
                : "No doctors available."}
            </div>
          )}

          <div className={s.tableWrapper}>
            <table className={s.table}>
              <thead className={s.tableHead}>
                <tr>
                  <th className={s.tableHeaderCell}>Doctor</th>
                  <th className={s.tableHeaderCell}>Specialization</th>
                  <th className={s.tableHeaderCell}>Fee</th>
                  <th className={s.tableHeaderCell}>Appointments</th>
                  <th className={s.tableHeaderCell}>Completed</th>
                  <th className={s.tableHeaderCell}>Canceled</th>
                  <th className={s.tableHeaderCell}>Total Earnings</th>
                </tr>
              </thead>

              <tbody className={s.tableBody}>
                {!loading &&
                  visibleDoctors.map((doctor, index) => (
                    <tr
                      key={doctor.id}
                      className={`${s.tableRow} ${
                        index % 2 === 0
                          ? s.tableRowEven
                          : s.tableRowOdd
                      }`}
                    >
                      <td className={`${s.tableCell} ${s.tableCellFlex}`}>
                        <div className={s.verticalLine} />
                        <DoctorImage
                          src={doctor.image}
                          alt={doctor.name}
                          className={s.doctorImage}
                        />
                        <div>
                          <div className={s.doctorName}>{doctor.name}</div>
                          <div className={s.doctorId}>
                            ID: {doctor.id}
                          </div>
                        </div>
                      </td>

                      <td
                        className={`${s.tableCell} ${s.doctorSpecialization}`}
                      >
                        {doctor.specialization}
                      </td>

                      <td className={`${s.tableCell} ${s.feeText}`}>
                        ₹ {doctor.fee.toLocaleString("en-IN")}
                      </td>

                      <td className={`${s.tableCell} ${s.appointmentsText}`}>
                        {doctor.appointments.total}
                      </td>

                      <td className={`${s.tableCell} ${s.completedText}`}>
                        {doctor.appointments.completed}
                      </td>

                      <td className={`${s.tableCell} ${s.canceledText}`}>
                        {doctor.appointments.canceled}
                      </td>

                      <td className={`${s.tableCell} ${s.earningsText}`}>
                        ₹ {doctor.earnings.toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className={s.mobileDoctorContainer}>
            <div className={s.mobileDoctorGrid}>
              {!loading &&
                visibleDoctors.map((doctor) => (
                  <MobileDoctorCard key={doctor.id} d={doctor} />
                ))}
            </div>
          </div>

          {loading && (
            <div className="px-6 py-8 text-center text-gray-500">
              Loading doctors...
            </div>
          )}

          {!loading && filteredDoctors.length > INITIAL_COUNT && (
            <div className={s.showMoreContainer}>
              <button
                type="button"
                onClick={() => setShowAll((previous) => !previous)}
                className={`${s.showMoreButton} ${s.cursorPointer}`}
              >
                {showAll
                  ? "Show Less"
                  : `Show More (${filteredDoctors.length - INITIAL_COUNT})`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

function DoctorImage({ src, alt, className }) {
  const [imageSrc, setImageSrc] = useState(src);

  useEffect(() => {
    setImageSrc(src);
  }, [src]);

  return (
    <img
      src={imageSrc}
      alt={alt}
      className={className}
      onError={() => {
        if (imageSrc !== "https://placehold.co/150x150?text=Doctor") {
          setImageSrc("https://placehold.co/150x150?text=Doctor");
        }
      }}
    />
  );
}

function StatCard({ icon, label, value }) {
  return (
    <div className={s.statCard}>
      <div className={s.statCardContent}>
        <div className={s.statIconContainer}>{icon}</div>
        <div className="min-w-0 flex-1">
          <div className={s.statLabel}>{label}</div>
          <div className={s.statValue}>{value}</div>
        </div>
      </div>
    </div>
  );
}

function MobileDoctorCard({ d }) {
  return (
    <div className={s.mobileDoctorCard}>
      <div className={s.mobileDoctorHeader}>
        <div className="flex min-w-0 items-center gap-3">
          <DoctorImage
            src={d.image}
            alt={d.name}
            className={s.mobileDoctorImage}
          />

          <div className="min-w-0">
            <div className={s.mobileDoctorName}>{d.name}</div>
            <div className={s.mobileDoctorSpecialization}>
              {d.specialization}
            </div>
          </div>
        </div>

        <div className={s.mobileDoctorFee}>
          ₹ {d.fee.toLocaleString("en-IN")}
        </div>
      </div>

      <div className={s.mobileStatsGrid}>
        <div>
          <div className={s.mobileStatLabel}>Appts</div>
          <div className={s.mobileStatValue}>
            {d.appointments.total}
          </div>
        </div>

        <div>
          <div className={s.mobileStatLabel}>Done</div>
          <div className={`${s.mobileStatValue} ${s.textEmerald600}`}>
            {d.appointments.completed}
          </div>
        </div>

        <div>
          <div className={s.mobileStatLabel}>Cancel</div>
          <div className={`${s.mobileStatValue} ${s.textRose500}`}>
            {d.appointments.canceled}
          </div>
        </div>
      </div>

      <div className={s.mobileEarningsContainer}>
        <div>Earned</div>
        <div className="font-semibold">
          ₹ {d.earnings.toLocaleString("en-IN")}
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;
