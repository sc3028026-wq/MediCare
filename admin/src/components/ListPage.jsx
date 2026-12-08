import React, { useState, useEffect, useMemo } from "react";
import { useAuth } from "@clerk/clerk-react";
import {
  BadgeIndianRupee,
  EyeClosed,
  Search,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { doctorListStyles } from "../assets/dummyStyles";

// Format date as DD MMM YYYY
function formatDateISO(iso) {
  if (!iso || typeof iso !== "string") return iso;

  const parts = iso.split("-");
  if (parts.length !== 3) return iso;

  const [y, m, d] = parts;
  const dateObj = new Date(Number(y), Number(m) - 1, Number(d));

  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  return `${Number(d)} ${monthNames[dateObj.getMonth()]} ${y}`;
}

// Normalize date strings without changing YYYY-MM-DD dates
function normalizeToDateString(value) {
  if (!value) return null;

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return value;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return date.toISOString().split("T")[0];
}

// Normalize schedule map
function buildScheduleMap(schedule) {
  const map = {};

  if (!schedule || typeof schedule !== "object") return map;

  Object.entries(schedule).forEach(([key, value]) => {
    const date = normalizeToDateString(key) || String(key);
    map[date] = Array.isArray(value) ? [...value] : [];
  });

  return map;
}

// Sort past dates first, nearest past date first
function getSortedScheduleDates(scheduleLike) {
  let keys = [];

  if (Array.isArray(scheduleLike)) {
    keys = scheduleLike.map(normalizeToDateString).filter(Boolean);
  } else if (scheduleLike && typeof scheduleLike === "object") {
    keys = Object.keys(scheduleLike)
      .map(normalizeToDateString)
      .filter(Boolean);
  }

  keys = [...new Set(keys)];

  const dateValue = (dateString) => {
    const [year, month, day] = dateString.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };

  const today = new Date();
  const todayValue = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const past = keys
    .filter((date) => dateValue(date) < todayValue)
    .sort((a, b) => dateValue(b) - dateValue(a));

  const future = keys
    .filter((date) => dateValue(date) >= todayValue)
    .sort((a, b) => dateValue(a) - dateValue(b));

  return [...past, ...future];
}

const ListPage = () => {
  const API_BASE = "https://medicare-backend-6h1y.onrender.com";
  const { getToken } = useAuth();

  const [doctors, setDoctors] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [filterStatus, setFilterStatus] = useState("all");
  const [loading, setLoading] = useState(false);

  const [isMobileScreen, setIsMobileScreen] = useState(false);

  // Detect mobile screen size
  useEffect(() => {
    function onResize() {
      setIsMobileScreen(window.innerWidth < 640);
    }

    onResize();
    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Fetch doctors from backend
  async function fetchDoctors() {
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/doctors`);
      const body = await response.json().catch(() => null);

      if (!response.ok || !body) {
        throw new Error(
          body?.message || `Failed to load doctors (${response.status})`
        );
      }

      if (body.success === false) {
        throw new Error(body.message || "Failed to load doctors");
      }

      const list = Array.isArray(body.data)
        ? body.data
        : Array.isArray(body.doctors)
        ? body.doctors
        : Array.isArray(body)
        ? body
        : [];

      setDoctors(
        list.map((doctor) => ({
          ...doctor,
          schedule: buildScheduleMap(doctor.schedule || {}),
        }))
      );
    } catch (error) {
      console.error("Error fetching doctors:", error);
      setDoctors([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDoctors();
  }, []);

  // Filter by availability and search query
  const filtered = useMemo(() => {
    const searchText = query.trim().toLowerCase();

    let list = doctors;

    if (filterStatus === "available") {
      list = list.filter(
        (doctor) =>
          String(doctor.availability || "").toLowerCase() === "available"
      );
    } else if (filterStatus === "unavailable") {
      list = list.filter(
        (doctor) =>
          String(doctor.availability || "").toLowerCase() !== "available"
      );
    }

    if (!searchText) return list;

    return list.filter((doctor) => {
      const name = String(doctor.name || "").toLowerCase();
      const specialization = String(
        doctor.specialization || ""
      ).toLowerCase();

      return (
        name.includes(searchText) ||
        specialization.includes(searchText)
      );
    });
  }, [doctors, query, filterStatus]);

  // Show six doctors initially
  const displayed = useMemo(() => {
    return showAll ? filtered : filtered.slice(0, 6);
  }, [filtered, showAll]);

  function toggle(id) {
    setExpanded((previous) => (previous === id ? null : id));
  }

  // Delete doctor with Clerk authentication
  async function removeDoctor(id) {
    const doctor = doctors.find(
      (item) => (item._id || item.id) === id
    );

    if (!doctor) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete ${
        doctor.name || "this doctor"
      }? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      const token = await getToken();

      if (!token) {
        alert("Authentication token not found. Please sign in again.");
        return;
      }

      const response = await fetch(`${API_BASE}/api/doctors/${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const body = await response.json().catch(() => null);

      if (!response.ok || body?.success === false) {
        console.error("Delete doctor failed:", response.status, body);

        if (response.status === 401) {
          alert(
            body?.message ||
              "Authentication failed. Please sign in again and retry."
          );
        } else if (response.status === 403) {
          alert(
            body?.message ||
              "You are not authorized to delete doctors."
          );
        } else {
          alert(
            body?.message ||
              `Failed to delete doctor (${response.status}).`
          );
        }

        return;
      }

      setDoctors((previous) =>
        previous.filter((item) => (item._id || item.id) !== id)
      );

      setExpanded((previous) => (previous === id ? null : previous));

      alert("Doctor deleted successfully.");
    } catch (error) {
      console.error("Error deleting doctor:", error);
      alert("Network error. Please check whether the backend server is running.");
    }
  }

  // Toggle availability filter
  function applyStatusFilter(status) {
    setFilterStatus((previous) =>
      previous === status ? "all" : status
    );

    setExpanded(null);
    setShowAll(false);
  }

  return (
    <div className={doctorListStyles.container}>
      <header className={doctorListStyles.headerContainer}>
        <div className={doctorListStyles.headerTopSection}>
          <div className={doctorListStyles.headerIconContainer}>
            <div className={doctorListStyles.headerIcon}>
              <Users
                size={20}
                className={doctorListStyles.headerIconSvg}
              />
            </div>

            <div>
              <h1 className={doctorListStyles.headerTitle}>
                Find a Doctor
              </h1>

              <p className={doctorListStyles.headerSubtitle}>
                Search by Name or Specialization
              </p>
            </div>
          </div>

          <div className={doctorListStyles.headerSearchContainer}>
            <div className={doctorListStyles.searchBox}>
              <Search
                size={16}
                className={doctorListStyles.searchIcon}
              />

              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search Doctors, Specialization"
                className={doctorListStyles.searchInput}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setQuery("");
                setExpanded(null);
                setShowAll(false);
                setFilterStatus("all");
              }}
              className={doctorListStyles.clearButton}
            >
              Clear
            </button>
          </div>
        </div>

        <div className={doctorListStyles.filterContainer}>
          <button
            type="button"
            onClick={() => applyStatusFilter("available")}
            className={doctorListStyles.filterButton(
              filterStatus === "available",
              "emerald"
            )}
          >
            Available
          </button>

          <button
            type="button"
            onClick={() => applyStatusFilter("unavailable")}
            className={doctorListStyles.filterButton(
              filterStatus === "unavailable",
              "red"
            )}
          >
            Unavailable
          </button>
        </div>
      </header>

      <main className={doctorListStyles.gridContainer}>
        {loading && (
          <div className={doctorListStyles.loadingContainer}>
            Loading Doctors...
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className={doctorListStyles.noResultsContainer}>
            {query.trim()
              ? "No doctors match your search."
              : "No doctors found."}
          </div>
        )}

        {displayed.map((doc) => {
          const id = doc._id || doc.id;
          const isOpen = expanded === id;

          const isAvailable =
            String(doc.availability || "").toLowerCase() === "available";

          const scheduleMap = buildScheduleMap(doc.schedule || {});
          const sortedDates = getSortedScheduleDates(scheduleMap);

          return (
            <article key={id} className={doctorListStyles.article}>
              <div className={doctorListStyles.articleContent}>
                {doc.imageUrl || doc.image ? (
                  <img
                    src={doc.imageUrl || doc.image}
                    alt={doc.name || "Doctor"}
                    className={doctorListStyles.doctorImage}
                  />
                ) : (
                  <div className={doctorListStyles.doctorImage}>
                    <Users size={32} />
                  </div>
                )}

                <div className={doctorListStyles.doctorInfoContainer}>
                  <div className={doctorListStyles.doctorHeader}>
                    <div className="min-w-0 w-full">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className={doctorListStyles.doctorName}>
                          {doc.name || "Unnamed Doctor"}
                        </h3>

                        <span
                          className={doctorListStyles.availabilityBadge(
                            isAvailable
                          )}
                        >
                          <span
                            className={doctorListStyles.availabilityDot(
                              isAvailable
                            )}
                          />
                          {isAvailable ? "Available" : "Unavailable"}
                        </span>
                      </div>

                      <div className={doctorListStyles.doctorDetails}>
                        {doc.specialization || "General Physician"} ·{" "}
                        {doc.experience ?? 0} years
                      </div>
                    </div>

                    <div className={doctorListStyles.ratingContainer}>
                      <div className={doctorListStyles.rating}>
                        <Star size={14} />
                        {doc.rating ?? 0}
                      </div>

                      <button
                        type="button"
                        aria-label="Toggle doctor details"
                        onClick={() => toggle(id)}
                        className={doctorListStyles.toggleButton(isOpen)}
                      >
                        <EyeClosed size={18} />
                      </button>
                    </div>
                  </div>

                  <div className={doctorListStyles.statsContainer}>
                    <div className={doctorListStyles.statsLabel}>
                      Patients
                    </div>

                    <div className={doctorListStyles.statsValue}>
                      <Users size={14} />
                      {doc.patients ?? 0}
                    </div>

                    <div className={doctorListStyles.actionContainer}>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => removeDoctor(id)}
                          className={doctorListStyles.deleteButton}
                        >
                          <Trash2 size={14} />
                          Delete
                        </button>

                        <div className={doctorListStyles.feesLabel}>
                          Fees:
                        </div>

                        <div className={doctorListStyles.feesValue}>
                          <BadgeIndianRupee size={18} />
                          {doc.fee ?? 0}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Expandable doctor details */}
              <div
                className={doctorListStyles.expandableContent}
                style={{
                  maxHeight: isOpen
                    ? isMobileScreen
                      ? 320
                      : 600
                    : 0,
                  transition:
                    "max-height 420ms cubic-bezier(.2,.9,.2,1), padding 220ms ease",
                  paddingTop: isOpen ? 16 : 0,
                  paddingBottom: isOpen ? 16 : 0,
                }}
              >
                {isOpen && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div className={doctorListStyles.aboutSection}>
                      <h4 className={doctorListStyles.aboutHeading}>
                        About
                      </h4>

                      <p className={doctorListStyles.aboutText}>
                        {doc.about || "No information available."}
                      </p>

                      <div className="mt-4">
                        <div className={doctorListStyles.qualificationsHeading}>
                          Qualifications
                        </div>

                        <div className={doctorListStyles.qualificationsText}>
                          {Array.isArray(doc.qualifications)
                            ? doc.qualifications.join(", ")
                            : doc.qualifications || "Not specified"}
                        </div>
                      </div>

                      <div className="mt-4">
                        <div className={doctorListStyles.scheduleHeading}>
                          Schedule
                        </div>

                        <div className="mt-2 flex flex-wrap gap-2">
                          {sortedDates.length === 0 && (
                            <p>No schedule available.</p>
                          )}

                          {sortedDates.map((date) => {
                            const slots = scheduleMap[date] || [];

                            return (
                              <div
                                key={date}
                                className="min-w-full md:min-w-0"
                              >
                                <div className={doctorListStyles.scheduleDate}>
                                  {formatDateISO(date)}
                                </div>

                                <div className="mt-1 flex flex-wrap gap-2">
                                  {slots.map((slot, index) => (
                                    <span
                                      key={`${date}-${index}`}
                                      className={doctorListStyles.scheduleSlot}
                                    >
                                      {slot}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <aside className={doctorListStyles.statsSidebar}>
                      <div className={doctorListStyles.statsItemHeading}>
                        Success
                      </div>

                      <div className={doctorListStyles.statsItemValue}>
                        {doc.success ?? 0}%
                      </div>

                      <div className={doctorListStyles.statsItemHeading}>
                        Patients
                      </div>

                      <div className={doctorListStyles.statsItemValue}>
                        {doc.patients ?? 0}
                      </div>

                      <div className={doctorListStyles.statsItemHeading}>
                        Location
                      </div>

                      <div className={doctorListStyles.locationValue}>
                        {doc.location || "Not specified"}
                      </div>
                    </aside>
                  </div>
                )}
              </div>
            </article>
          );
        })}

        {!loading && filtered.length > 6 && (
          <div className={doctorListStyles.showMoreContainer}>
            <button
              type="button"
              onClick={() => setShowAll((previous) => !previous)}
              className={doctorListStyles.showMoreButton}
            >
              {showAll
                ? "Show Less"
                : `Show more (${filtered.length - 6})`}
            </button>
          </div>
        )}
      </main>
    </div>
  );
};

export default ListPage;