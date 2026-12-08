import React, { useEffect, useMemo, useState } from "react";
import { serviceAppointmentsStyles } from "../assets/dummyStyles";
import {
  Loader2,
  SearchIcon,
  XIcon,
  CheckCircle,
  XCircle,
  User,
  Phone,
  BadgeIndianRupee,
  Calendar,
  Clock,
} from "lucide-react";

const API_BASE = "https://medicare-backend-6h1y.onrender.com";

// HELPER FUNCTIONS
function formatTwo(n) {
  return String(n).padStart(2, "0");
}

function formatDateNice(dateStr) {
  if (!dateStr) return "";

  const d = new Date(`${dateStr}T00:00:00`);

  if (Number.isNaN(d.getTime())) return dateStr;

  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function parseTimeToParts(timeStr) {
  if (!timeStr) {
    return { hour: 12, minute: 0, ampm: "AM" };
  }

  const match = String(timeStr).match(
    /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i
  );

  if (match) {
    const hh = Number(match[1]);
    const minute = Number(match[2]);
    const ampm = match[3] ? match[3].toUpperCase() : null;

    if (!ampm) {
      return {
        hour: hh % 12 === 0 ? 12 : hh % 12,
        minute,
        ampm: hh >= 12 ? "PM" : "AM",
      };
    }

    return {
      hour: hh,
      minute,
      ampm,
    };
  }

  return { hour: 12, minute: 0, ampm: "AM" };
}

function timePartsToInputValue(a) {
  const hour = Number(a.hour || 0);
  const minute = Number(a.minute || 0);

  let hh24 = hour % 12;

  if ((a.ampm || "AM").toUpperCase() === "PM") {
    hh24 += 12;
  }

  if (a.ampm === "AM" && hour === 12) {
    hh24 = 0;
  }

  if (a.ampm === "PM" && hour === 12) {
    hh24 = 12;
  }

  return `${formatTwo(hh24)}:${formatTwo(minute)}`;
}

function formatTimeDisplay(a) {
  return `${formatTwo(a.hour)}:${formatTwo(a.minute)} ${a.ampm}`;
}

// STATUS BADGE
function StatusBadge({ status }) {
  const classes = serviceAppointmentsStyles.statusBadge(status);

  return (
    <span className={classes}>
      {status === "Confirmed" && <CheckCircle className="h-4 w-4" />}
      {status === "Canceled" && <XCircle className="h-4 w-4" />}
      {status}
    </span>
  );
}

// TOAST
function Toast({ toasts, removeToast }) {
  return (
    <div className={serviceAppointmentsStyles.toastContainer}>
      {toasts.map((t) => (
        <div key={t.id} className={serviceAppointmentsStyles.toast}>
          <div className={serviceAppointmentsStyles.toastContent}>
            <div className="mt-0.5">
              <Loader2
                className={serviceAppointmentsStyles.toastSpinner}
              />
            </div>

            <div className={serviceAppointmentsStyles.toastText}>
              <div className={serviceAppointmentsStyles.toastTitle}>
                {t.title}
              </div>

              <div className={serviceAppointmentsStyles.toastMessage}>
                {t.message}
              </div>
            </div>

            <button
              onClick={() => removeToast(t.id)}
              className={serviceAppointmentsStyles.toastCloseButton}
              aria-label="Close toast"
            >
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

// STATUS SELECT
function StatusSelect({ appointment, onChange, disabled }) {
  const terminal =
    appointment.status === "Completed" ||
    appointment.status === "Canceled";

  const options = [
    { value: "Pending", label: "Pending" },
    { value: "Confirmed", label: "Confirmed" },
    { value: "Completed", label: "Completed" },
    { value: "Canceled", label: "Canceled" },
  ];

  return (
    <select
      value={appointment.status}
      onChange={(e) => onChange(e.target.value)}
      disabled={terminal || disabled}
      className={serviceAppointmentsStyles.statusSelect(terminal)}
      title={terminal ? "Status cannot be changed" : "Change status"}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

// TODAY'S DATE
function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${y}-${m}-${day}`;
}

// DATE COMPARISON
function isDateBefore(aDateStr, bDateStr) {
  if (!aDateStr || !bDateStr) return false;

  const a = new Date(`${aDateStr}T00:00:00`);
  const b = new Date(`${bDateStr}T00:00:00`);

  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    return false;
  }

  return a.getTime() < b.getTime();
}

// RESCHEDULE BUTTON
function RescheduleButton({ appointment, onReschedule, disabled }) {
  const terminal =
    appointment.status === "Completed" ||
    appointment.status === "Canceled";

  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(appointment.date || getTodayISO());
  const [time, setTime] = useState(timePartsToInputValue(appointment));

  useEffect(() => {
    const todayISO = getTodayISO();
    const baseDate = appointment.date || "";

    const initialDate =
      baseDate && !isDateBefore(baseDate, todayISO)
        ? baseDate
        : todayISO;

    setDate(initialDate);
    setTime(timePartsToInputValue(appointment));
  }, [
    appointment.date,
    appointment.hour,
    appointment.minute,
    appointment.ampm,
  ]);

  function save() {
    if (!date || !time) return;

    if (isDateBefore(date, getTodayISO())) {
      alert("Please choose today or a future date for rescheduling.");
      return;
    }

    onReschedule(date, time);
    setEditing(false);
  }

  function cancel() {
    const todayISO = getTodayISO();
    const baseDate = appointment.date || "";

    const restoreDate =
      baseDate && !isDateBefore(baseDate, todayISO)
        ? baseDate
        : todayISO;

    setDate(restoreDate);
    setTime(timePartsToInputValue(appointment));
    setEditing(false);
  }

  return (
    <div className="w-full">
      {!editing ? (
        <div className="flex justify-end">
          <button
            onClick={() => setEditing(true)}
            disabled={terminal || disabled}
            title={
              terminal
                ? "Cannot reschedule completed/canceled"
                : "Reschedule"
            }
            className={serviceAppointmentsStyles.rescheduleButton(
              terminal
            )}
          >
            Reschedule
          </button>
        </div>
      ) : (
        <div className={serviceAppointmentsStyles.rescheduleEditContainer}>
          <input
            type="date"
            value={date}
            min={getTodayISO()}
            onChange={(e) => setDate(e.target.value)}
            className={serviceAppointmentsStyles.rescheduleDateInput}
          />

          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={serviceAppointmentsStyles.rescheduleTimeInput}
          />

          <div className={serviceAppointmentsStyles.rescheduleActions}>
            <button
              onClick={save}
              className={serviceAppointmentsStyles.rescheduleSaveButton}
            >
              Save
            </button>

            <button
              onClick={cancel}
              className={serviceAppointmentsStyles.rescheduleCancelButton}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// SERVICE APPOINTMENTS PAGE
const ServiceAppointmentsPage = () => {
  const [appointments, setAppointments] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // DEBOUNCED SEARCH
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);

    return () => clearTimeout(timer);
  }, [search]);

  // FETCH APPOINTMENTS
  useEffect(() => {
    fetchAppointments();
  }, []);

  function pushToast(title, message) {
    const toastId = Date.now() + Math.random();

    setToasts((current) => [
      ...current,
      { id: toastId, title, message },
    ]);
  }

  function removeToast(id) {
    setToasts((current) =>
      current.filter((toast) => toast.id !== id)
    );
  }

  async function fetchAppointments() {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments?limit=500`
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));

        throw new Error(
          body?.message ||
            `Failed to fetch appointments (${response.status})`
        );
      }

      const body = await response.json();

      const list = Array.isArray(body)
        ? body
        : Array.isArray(body.appointments)
          ? body.appointments
          : Array.isArray(body.items)
            ? body.items
            : Array.isArray(body.data)
              ? body.data
              : [];

      const normalized = list.map((a) => {
        const timeStr =
          a.rescheduledTo?.time ||
          a.time ||
          a.slot?.time ||
          (a.hour !== undefined && a.minute !== undefined
            ? `${formatTwo(a.hour)}:${formatTwo(a.minute)} ${a.ampm || "AM"}`
            : "");

        const parsed = parseTimeToParts(timeStr);

        return {
          id: a._id || a.id,
          patientName:
            a.patientName ||
            a.name ||
            a.raw?.patientName ||
            "Unknown",
          gender: a.gender || a.raw?.gender || "",
          mobile: a.mobile || a.phone || "",
          age: a.age || a.raw?.age || "",
          serviceName:
            a.serviceName ||
            (typeof a.service === "string" ? a.service : a.service?.name) ||
            a.raw?.serviceName ||
            (a.notes || "").slice(0, 40),
          fees: a.fees ?? a.fee ?? a.payment?.amount ?? 0,
          date:
            a.rescheduledTo?.date ||
            a.date ||
            a.slot?.date ||
            "",
          hour: parsed.hour,
          minute: parsed.minute,
          ampm: parsed.ampm,
          status: a.status || a.payment?.status || "Pending",
          raw: a,
        };
      });

      setAppointments(normalized);
    } catch (err) {
      console.error("fetchAppointments:", err);
      setError(err.message || "Failed to load appointments");
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }

  // AUTO-HIDE TOASTS
  useEffect(() => {
    if (toasts.length === 0) return;

    const timers = toasts.map((toast) =>
      setTimeout(() => {
        setToasts((current) =>
          current.filter((item) => item.id !== toast.id)
        );
      }, 3000)
    );

    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [toasts]);

  function extractUpdated(body) {
    return body?.data || body?.appointment || body || {};
  }

  // UPDATE STATUS
  async function changeStatusRemote(id, newStatus) {
    const oldAppointment = appointments.find((a) => a.id === id);

    if (!oldAppointment) return;

    if (
      oldAppointment.status === "Completed" ||
      oldAppointment.status === "Canceled"
    ) {
      pushToast(
        "Cannot change status",
        `Appointment #${id} is already ${oldAppointment.status}.`
      );
      return;
    }

    setAppointments((current) =>
      current.map((a) =>
        a.id === id ? { ...a, status: newStatus } : a
      )
    );

    pushToast("Updating status", `Appointment #${id} → ${newStatus}`);

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments/${id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));

        throw new Error(
          body?.message || `Status update failed (${response.status})`
        );
      }

      const body = await response.json();
      const updated = extractUpdated(body);

      setAppointments((current) =>
        current.map((a) => {
          if (a.id !== id) return a;

          const parsed = parseTimeToParts(
            updated.rescheduledTo?.time ||
              updated.time ||
              a.raw?.rescheduledTo?.time ||
              a.raw?.time ||
              `${formatTwo(a.hour)}:${formatTwo(a.minute)} ${a.ampm}`
          );

          return {
            ...a,
            status: updated.status || newStatus,
            date:
              updated.rescheduledTo?.date ||
              updated.date ||
              a.date,
            hour: parsed.hour,
            minute: parsed.minute,
            ampm: parsed.ampm,
            raw: updated,
          };
        })
      );

      pushToast(
        "Status updated",
        `Appointment #${id} is now ${newStatus}`
      );
    } catch (err) {
      console.error("changeStatusRemote:", err);

      setAppointments((current) =>
        current.map((a) =>
          a.id === id
            ? { ...a, status: oldAppointment.status }
            : a
        )
      );

      pushToast(
        "Update failed",
        err.message || "Failed to update status"
      );
    }
  }

  // RESCHEDULE APPOINTMENT
  async function rescheduleRemote(id, dateStr, time24) {
    const appointment = appointments.find((a) => a.id === id);

    if (!appointment) return;

    const [hh, mm] = time24.split(":").map(Number);
    const hour12 = hh % 12 === 0 ? 12 : hh % 12;
    const ampm = hh >= 12 ? "PM" : "AM";
    const timeStr = `${formatTwo(hour12)}:${formatTwo(mm)} ${ampm}`;

    setAppointments((current) =>
      current.map((a) =>
        a.id === id
          ? {
              ...a,
              date: dateStr,
              hour: hour12,
              minute: mm,
              ampm,
              status: "Rescheduled",
            }
          : a
      )
    );

    pushToast(
      "Rescheduling",
      `Appointment #${id} → ${formatDateNice(dateStr)} ${timeStr}`
    );

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments/${id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rescheduledTo: {
              date: dateStr,
              time: timeStr,
            },
            status: "Rescheduled",
          }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));

        throw new Error(
          body?.message || `Reschedule failed (${response.status})`
        );
      }

      const body = await response.json();
      const updated = extractUpdated(body);

      const finalDate =
        updated.rescheduledTo?.date ||
        updated.date ||
        dateStr ||
        appointment.date;

      const finalTimeStr =
        updated.rescheduledTo?.time ||
        updated.time ||
        timeStr;

      const parsed = parseTimeToParts(finalTimeStr);

      setAppointments((current) =>
        current.map((a) =>
          a.id === id
            ? {
                ...a,
                date: finalDate,
                hour: parsed.hour,
                minute: parsed.minute,
                ampm: parsed.ampm,
                status: updated.status || "Rescheduled",
                raw: updated,
              }
            : a
        )
      );

      pushToast(
        "Rescheduled",
        `Appointment #${id} moved to ${formatDateNice(finalDate)} ${finalTimeStr}`
      );
    } catch (err) {
      console.error("rescheduleRemote:", err);

      pushToast(
        "Reschedule failed",
        err.message || "Failed to reschedule — reloading"
      );

      await fetchAppointments();
    }
  }

  // CANCEL APPOINTMENT
  async function cancelRemote(id) {
    const appointment = appointments.find((a) => a.id === id);

    if (!appointment || appointment.status === "Canceled") return;

    if (
      !window.confirm(
        `Mark appointment for ${appointment.patientName} on ${formatDateNice(
          appointment.date
        )} as CANCELED?`
      )
    ) {
      return;
    }

    setAppointments((current) =>
      current.map((a) =>
        a.id === id ? { ...a, status: "Canceled" } : a
      )
    );

    pushToast("Canceling", `Appointment #${id} is being canceled`);

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments/${id}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));

        throw new Error(
          body?.message || `Cancel failed (${response.status})`
        );
      }

      const body = await response.json();
      const updated = extractUpdated(body);

      setAppointments((current) =>
        current.map((a) =>
          a.id === id
            ? {
                ...a,
                status: updated.status || "Canceled",
                raw: updated,
              }
            : a
        )
      );

      pushToast("Canceled", `Appointment #${id} canceled`);
    } catch (err) {
      console.error("cancelRemote:", err);

      pushToast(
        "Cancel failed",
        err.message || "Failed to cancel — reloading"
      );

      await fetchAppointments();
    }
  }

  // FILTER APPOINTMENTS
  const filtered = useMemo(() => {
    const query = debouncedSearch.toLowerCase();

    return appointments
      .filter((a) =>
        query
          ? (a.patientName || "").toLowerCase().includes(query) ||
            (a.serviceName || "").toLowerCase().includes(query)
          : true
      )
      .filter((a) =>
        statusFilter ? a.status === statusFilter : true
      );
  }, [appointments, debouncedSearch, statusFilter]);

  // APPOINTMENT TIMESTAMP
  function getTimestamp(appointment) {
    try {
      const [year, month, day] = (
        appointment.date || "1970-01-01"
      )
        .split("-")
        .map(Number);

      let hour = Number(appointment.hour) || 0;

      if (appointment.ampm === "PM" && hour !== 12) {
        hour += 12;
      }

      if (appointment.ampm === "AM" && hour === 12) {
        hour = 0;
      }

      const minute = Number(appointment.minute) || 0;

      return new Date(
        year,
        (month || 1) - 1,
        day || 1,
        hour,
        minute
      ).getTime();
    } catch {
      return 0;
    }
  }

  // SORT APPOINTMENTS BY DATE AND TIME
  const displayList = useMemo(() => {
    const copy = filtered.slice();

    copy.sort((a, b) => getTimestamp(b) - getTimestamp(a));

    return copy;
  }, [filtered]);

  return (
    <div className={serviceAppointmentsStyles.container}>
      <header className={serviceAppointmentsStyles.headerContainer}>
        <div className={serviceAppointmentsStyles.headerTitleContainer}>
          <h1 className={serviceAppointmentsStyles.headerTitle}>
            Appointments
          </h1>

          <p className={serviceAppointmentsStyles.headerSubtitle}>
            Manage patient bookings - quick search &amp; status controls
          </p>
        </div>

        <div className={serviceAppointmentsStyles.searchContainer}>
          <div className={serviceAppointmentsStyles.searchInputWrapper}>
            <label className={serviceAppointmentsStyles.searchLabel}>
              <span className="sr-only">Search Appointments</span>

              <div className="flex items-center gap-2 relative w-full">
                <div
                  className={
                    serviceAppointmentsStyles.searchIconContainer
                  }
                >
                  <SearchIcon
                    className={serviceAppointmentsStyles.searchIcon}
                  />
                </div>

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by patient or service..."
                  className={serviceAppointmentsStyles.searchInput}
                />

                {search && (
                  <button
                    type="button"
                    className={
                      serviceAppointmentsStyles.clearSearchButton
                    }
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                  >
                    <XIcon
                      className={
                        serviceAppointmentsStyles.clearSearchIcon
                      }
                    />
                  </button>
                )}
              </div>
            </label>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={
                serviceAppointmentsStyles.statusFilterSelect
              }
              title="Filter by status"
            >
              <option value="">All</option>
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Rescheduled">Rescheduled</option>
              <option value="Completed">Completed</option>
              <option value="Canceled">Canceled</option>
            </select>
          </div>

          <div className={serviceAppointmentsStyles.searchInfo}>
            <div>
              {displayList.length} result
              {displayList.length !== 1 ? "s" : ""}
            </div>

            <div>
              <button
                onClick={fetchAppointments}
                className={serviceAppointmentsStyles.refreshButton}
                disabled={loading}
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
        </div>
      </header>

      {loading ? (
        <div className={serviceAppointmentsStyles.loadingContainer}>
          <Loader2 className="animate-spin" />
          Loading appointments...
        </div>
      ) : error ? (
        <div className={serviceAppointmentsStyles.errorContainer}>
          {error}
        </div>
      ) : (
        <div className={serviceAppointmentsStyles.gridContainer}>
          {displayList.length === 0 ? (
            <div
              className={
                serviceAppointmentsStyles.noResultsContainer
              }
            >
              <div
                className={
                  serviceAppointmentsStyles.noResultsIcon
                }
              >
                <SearchIcon />
              </div>

              <div
                className={
                  serviceAppointmentsStyles.noResultsText
                }
              >
                No appointments match your search
              </div>

              <div
                className={
                  serviceAppointmentsStyles.noResultsSubtext
                }
              >
                Try a different patient name or service
              </div>
            </div>
          ) : (
            displayList.map((a) => {
              const isLocked =
                a.status === "Completed" ||
                a.status === "Canceled";

              return (
                <article
                  key={a.id}
                  className={serviceAppointmentsStyles.article}
                >
                  <div className={serviceAppointmentsStyles.cardInner}>
                    <div>
                      <div
                        className={
                          serviceAppointmentsStyles.cardHeader
                        }
                      >
                        <div
                          className={
                            serviceAppointmentsStyles.patientInfoContainer
                          }
                        >
                          <div
                            className={
                              serviceAppointmentsStyles.patientAvatar
                            }
                          >
                            <User
                              className={
                                serviceAppointmentsStyles.patientAvatarIcon
                              }
                            />
                          </div>

                          <div>
                            <div
                              className={
                                serviceAppointmentsStyles.patientName
                              }
                            >
                              {a.patientName}
                            </div>

                            <div
                              className={
                                serviceAppointmentsStyles.patientDetails
                              }
                            >
                              {a.gender} • {a.age} yrs
                            </div>
                          </div>
                        </div>

                        <div
                          className={
                            serviceAppointmentsStyles.statusContainer
                          }
                        >
                          <StatusBadge status={a.status} />

                          <div className="mt-1">
                            <StatusSelect
                              appointment={a}
                              onChange={(status) =>
                                changeStatusRemote(a.id, status)
                              }
                              disabled={false}
                            />
                          </div>
                        </div>
                      </div>

                      <div
                        className={
                          serviceAppointmentsStyles.detailsContainer
                        }
                      >
                        <div
                          className={
                            serviceAppointmentsStyles.detailItem
                          }
                        >
                          <Phone
                            className={
                              serviceAppointmentsStyles.detailIcon
                            }
                          />

                          <span
                            className={
                              serviceAppointmentsStyles.detailText
                            }
                          >
                            {a.mobile}
                          </span>
                        </div>

                        <div
                          className={
                            serviceAppointmentsStyles.detailItem
                          }
                        >
                          <BadgeIndianRupee
                            className={
                              serviceAppointmentsStyles.detailIcon
                            }
                          />

                          <span
                            className={
                              serviceAppointmentsStyles.feesText
                            }
                          >
                            Fees: ₹{a.fees}
                          </span>
                        </div>

                        <div
                          className={
                            serviceAppointmentsStyles.detailItem
                          }
                        >
                          <Calendar
                            className={
                              serviceAppointmentsStyles.detailIcon
                            }
                          />

                          <span
                            className={
                              serviceAppointmentsStyles.detailText
                            }
                          >
                            Date: {formatDateNice(a.date)}
                          </span>
                        </div>

                        <div
                          className={
                            serviceAppointmentsStyles.detailItem
                          }
                        >
                          <Clock
                            className={
                              serviceAppointmentsStyles.detailIcon
                            }
                          />

                          <span
                            className={
                              serviceAppointmentsStyles.detailText
                            }
                          >
                            Time: {formatTimeDisplay(a)}
                          </span>
                        </div>

                        <div
                          className={
                            serviceAppointmentsStyles.serviceText
                          }
                        >
                          Service:{" "}
                          <span
                            className={
                              serviceAppointmentsStyles.serviceName
                            }
                          >
                            {a.serviceName}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className={
                        serviceAppointmentsStyles.actionsContainer
                      }
                    >
                      <div
                        className={
                          serviceAppointmentsStyles.actionsInnerContainer
                        }
                      >
                        <div className="flex-1">
                          <RescheduleButton
                            appointment={a}
                            onReschedule={(date, time) =>
                              rescheduleRemote(a.id, date, time)
                            }
                            disabled={false}
                          />
                        </div>

                        <div className="ml-3">
                          <button
                            onClick={() => cancelRemote(a.id)}
                            disabled={isLocked}
                            className={serviceAppointmentsStyles.cancelButton(
                              isLocked
                            )}
                            title={
                              isLocked
                                ? "Cannot cancel"
                                : "Cancel appointment"
                            }
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      <Toast toasts={toasts} removeToast={removeToast} />

      <div className={serviceAppointmentsStyles.legendContainer}>
        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-amber-400`}
          />{" "}
          <span>Pending</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-emerald-400`}
          />{" "}
          <span>Confirmed</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-red-400`}
          />{" "}
          <span>Canceled</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-sky-400`}
          />{" "}
          <span>Completed</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-indigo-400`}
          />{" "}
          <span>Rescheduled</span>
        </div>
      </div>

      <style>{serviceAppointmentsStyles.animatedBorderStyle}</style>
    </div>
  );
};

export default ServiceAppointmentsPage;