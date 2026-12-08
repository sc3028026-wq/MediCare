import React, { useState, useRef, useEffect } from "react";
import {
  Image as ImageIcon,
  Edit2,
  Trash2,
  Check,
  X,
  ChevronDown,
  Search,
  Calendar,
  Plus,
} from "lucide-react";
import { serviceListStyles as s } from "../assets/dummyStyles";

const API_BASE = "https://medicare-backend-6h1y.onrender.com";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function getTodayISO() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function slotDateTimeToMs(slot) {
  if (!slot?.date) return 0;

  const [year, month, day] = slot.date.split("-").map(Number);

  if (!year || !month || !day) return 0;

  let hour = Number(slot.hour || 0);
  const minute = Number(slot.minute || 0);
  const ampm = String(slot.ampm || "AM").toUpperCase();

  if (ampm === "AM") {
    if (hour === 12) hour = 0;
  } else if (hour !== 12) {
    hour += 12;
  }

  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

function formatDateHuman(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return "";

  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;

  const [year, month, day] = parts;
  const monthIndex = Number(month) - 1;
  const monthName = MONTHS[monthIndex] || month;

  return `${Number(day)} ${monthName} ${year}`;
}

function parseSlotTime(timeStr) {
  const raw = String(timeStr || "").trim();

  let match = raw.match(
    /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s*[•-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)?$/i
  );

  if (match) {
    const [, day, monthShort, year, hourValue, minuteValue, ampmValue] =
      match;

    const monthIndex = MONTHS.findIndex(
      (month) => month.toLowerCase() === monthShort.toLowerCase()
    );

    const month = String(monthIndex >= 0 ? monthIndex + 1 : 1).padStart(
      2,
      "0"
    );

    return {
      date: `${year}-${month}-${String(day).padStart(2, "0")}`,
      hour: String(Number(hourValue)),
      minute: String(minuteValue).padStart(2, "0"),
      ampm: (ampmValue || "AM").toUpperCase(),
      raw,
    };
  }

  match = raw.match(
    /^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/
  );

  if (match) {
    const [, date, hourValue, minuteValue] = match;

    let hour = "10";
    let minute = "00";
    let ampm = "AM";

    if (hourValue !== undefined) {
      const hour24 = Number(hourValue);

      minute = String(Number(minuteValue || "0")).padStart(2, "0");

      if (hour24 === 0) {
        hour = "12";
        ampm = "AM";
      } else if (hour24 === 12) {
        hour = "12";
        ampm = "PM";
      } else if (hour24 > 12) {
        hour = String(hour24 - 12);
        ampm = "PM";
      } else {
        hour = String(hour24);
      }
    }

    return { date, hour, minute, ampm, raw };
  }

  match = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);

  if (match) {
    return {
      date: "",
      hour: String(Number(match[1])),
      minute: String(match[2]).padStart(2, "0"),
      ampm: (match[3] || "AM").toUpperCase(),
      raw,
    };
  }

  return {
    date: "",
    hour: "10",
    minute: "00",
    ampm: "AM",
    raw,
  };
}

function convertSlotsForUI(slots = []) {
  if (!Array.isArray(slots)) return [];

  return slots.map((slot, index) => {
    if (typeof slot === "object" && slot !== null) {
      return {
        id: slot.id || `s-${index}`,
        date: slot.date || "",
        hour: String(slot.hour || "10"),
        minute: String(slot.minute || "00").padStart(2, "0"),
        ampm: String(slot.ampm || "AM").toUpperCase(),
        raw: slot.raw || "",
      };
    }

    return {
      id: `s-${index}`,
      ...parseSlotTime(slot),
    };
  });
}

function parseFrontendSlotString(date, timeStr) {
  const parsed = parseSlotTime(timeStr);

  return {
    ...parsed,
    date: date || parsed.date || "",
    raw: timeStr,
  };
}

function convertSlotsMapToArray(slotsMap) {
  try {
    if (!slotsMap || typeof slotsMap !== "object") return [];

    const result = [];

    for (const [date, times] of Object.entries(slotsMap)) {
      const values = Array.isArray(times) ? times : [];

      values.forEach((time, index) => {
        result.push({
          id: `${date}-${index}`,
          ...parseFrontendSlotString(date, time),
        });
      });
    }

    return result;
  } catch (error) {
    console.error("convertSlotsMapToArray error:", error);
    return [];
  }
}

function sortSlotsForDisplay(slots = []) {
  if (!Array.isArray(slots)) return [];

  const today = getTodayISO();

  return [...slots].sort((a, b) => {
    const aDate = a.date || "";
    const bDate = b.date || "";

    const aPast = aDate && aDate < today;
    const bPast = bDate && bDate < today;

    if (aPast !== bPast) return aPast ? -1 : 1;

    if (aPast && bPast && aDate !== bDate) {
      return bDate.localeCompare(aDate);
    }

    if (!aPast && !bPast && aDate !== bDate) {
      return aDate.localeCompare(bDate);
    }

    return slotDateTimeToMs(a) - slotDateTimeToMs(b);
  });
}

function slotsToFormattedStrings(slots = []) {
  return slots.map((slot) => {
    if (typeof slot === "string") return slot;

    const parts = String(slot.date || "").split("-");
    const year = parts[0] || "";
    const monthNumber = Number(parts[1] || 1);
    const day = parts[2]
      ? String(Number(parts[2])).padStart(2, "0")
      : "";

    const monthName = MONTHS[monthNumber - 1] || MONTHS[0];
    const hour = String(slot.hour || "10").padStart(2, "0");
    const minute = String(slot.minute || "00").padStart(2, "0");
    const ampm = String(slot.ampm || "AM").toUpperCase();

    if (!day || !year) {
      return slot.raw || `${hour}:${minute} ${ampm}`;
    }

    return `${day} ${monthName} ${year} • ${hour}:${minute} ${ampm}`;
  });
}

function validateSlots(slots = []) {
  const today = getTodayISO();

  for (const slot of slots) {
    if (!slot) {
      return {
        valid: false,
        message: "Please fill all slot date/time fields.",
      };
    }

    if (!slot.date || !/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) {
      return {
        valid: false,
        message: "Please provide a valid date for every slot.",
      };
    }

    const date = new Date(`${slot.date}T00:00:00`);

    if (
      Number.isNaN(date.getTime()) ||
      date.getFullYear() !== Number(slot.date.slice(0, 4)) ||
      date.getMonth() + 1 !== Number(slot.date.slice(5, 7)) ||
      date.getDate() !== Number(slot.date.slice(8, 10))
    ) {
      return {
        valid: false,
        message: "Please provide a valid calendar date.",
      };
    }

    if (slot.date < today) {
      return {
        valid: false,
        message: "Past dates are not allowed.",
      };
    }

    if (!/^(?:[1-9]|1[0-2])$/.test(String(slot.hour))) {
      return {
        valid: false,
        message: "Please select an hour between 1 and 12.",
      };
    }

    if (!/^\d{2}$/.test(String(slot.minute))) {
      return {
        valid: false,
        message: "Please select a valid minute.",
      };
    }

    const minute = Number(slot.minute);

    if (minute < 0 || minute > 59) {
      return {
        valid: false,
        message: "Minutes must be between 00 and 59.",
      };
    }

    if (!["AM", "PM"].includes(slot.ampm)) {
      return {
        valid: false,
        message: "Please select AM or PM.",
      };
    }

    if (slotDateTimeToMs(slot) <= Date.now()) {
      return {
        valid: false,
        message: "Please select a future date and time for every slot.",
      };
    }
  }

  return { valid: true };
}

function findDuplicateInSlots(slots = []) {
  const seen = new Set();

  for (const slot of slots) {
    const key = `${slot.date}|${slot.hour}|${String(slot.minute).padStart(
      2,
      "0"
    )}|${slot.ampm}`;

    if (seen.has(key)) return key;

    seen.add(key);
  }

  return null;
}

export default function ListServicePage() {
  const [services, setServices] = useState([]);
  const [openDetails, setOpenDetails] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState("all");
  const [editForm, setEditForm] = useState(null);
  const [toasts, setToasts] = useState([]);

  const fileRef = useRef(null);

  const todayISO = getTodayISO();

  function addToast(
    message,
    type = "success",
    ttl = 3000,
    position = "bottom-right",
    animated = false
  ) {
    const id = Date.now() + Math.random();

    setToasts((current) => [
      ...current,
      { id, message, type, position, animated },
    ]);

    setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, ttl);
  }

  async function fetchServices() {
    try {
      const response = await fetch(`${API_BASE}/api/services`);
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        console.error("Failed to fetch services:", body);
        addToast("Failed to load services", "error");
        setServices([]);
        return;
      }

      const items = Array.isArray(body)
        ? body
        : body?.data || body?.services || body?.items || [];

      if (!Array.isArray(items)) {
        setServices([]);
        return;
      }

      const normalized = items.map((service) => {
        const instructions =
          service.instructions || service.preInstructions || [];

        const slots = Array.isArray(service.slots)
          ? convertSlotsForUI(service.slots)
          : convertSlotsMapToArray(service.slots);

        return {
          id: service._id || service.id,
          name: service.name || "",
          about: service.about || "",
          instructions: Array.isArray(instructions)
            ? instructions
            : [],
          instructionsText: Array.isArray(instructions)
            ? instructions.join("\n")
            : "",
          price: service.price ?? service.fee ?? 0,
          available:
            service.available ??
            (String(service.availability || "").toLowerCase() ===
              "available"),
          image:
            service.image ||
            service.imageUrl ||
            service.imageSrc ||
            service.imageSmall ||
            "",
          slots,
          _raw: service,
        };
      });

      setServices(normalized);
    } catch (error) {
      console.error("fetchServices error:", error);
      addToast("Network error while loading services", "error");
      setServices([]);
    }
  }

  useEffect(() => {
    fetchServices();
  }, []);

  function toggleDetails(id) {
    setOpenDetails((previous) => ({
      ...previous,
      [id]: !previous[id],
    }));
  }

  async function startEdit(service) {
    let latest = service._raw || service;

    if (service.id) {
      try {
        const response = await fetch(
          `${API_BASE}/api/services/${service.id}`
        );
        const body = await response.json().catch(() => null);

        if (response.ok && body) {
          latest = body.data || body.service || body;
        }
      } catch (error) {
        console.error("Could not fetch service details:", error);
      }
    }

    const instructions =
      latest.instructions || latest.preInstructions || [];

    const normalized = {
      id: latest._id || latest.id || service.id,
      name: latest.name || "",
      about: latest.about || "",
      instructionsText: Array.isArray(instructions)
        ? instructions.join("\n")
        : "",
      price: latest.price ?? latest.fee ?? 0,
      available:
        latest.available ??
        (String(latest.availability || "").toLowerCase() === "available"),
      imagePreview:
        latest.imageUrl ||
        latest.image ||
        latest.imageSrc ||
        service.image ||
        "",
      imageFile: null,
      slots: sortSlotsForDisplay(
        Array.isArray(latest.slots)
          ? convertSlotsForUI(latest.slots)
          : convertSlotsMapToArray(latest.slots)
      ),
    };

    setEditingId(normalized.id);
    setEditForm(normalized);
    setOpenDetails((previous) => ({
      ...previous,
      [normalized.id]: true,
    }));
  }

  function cancelEdit() {
    if (
      editForm?.imagePreview &&
      editForm.imagePreview.startsWith("blob:")
    ) {
      URL.revokeObjectURL(editForm.imagePreview);
    }

    setEditingId(null);
    setEditForm(null);
  }

  async function saveEdit() {
    if (!editForm) return;

    if (editForm.slots.length > 0) {
      const validation = validateSlots(editForm.slots);

      if (!validation.valid) {
        addToast(validation.message, "error");
        return;
      }

      const duplicateKey = findDuplicateInSlots(editForm.slots);

      if (duplicateKey) {
        const [date, hour, minute, ampm] = duplicateKey.split("|");

        addToast(
          `Duplicate slot detected: ${formatDateHuman(
            date
          )} — ${hour}:${minute} ${ampm}`,
          "error",
          4000,
          "top-right",
          true
        );

        return;
      }
    }

    try {
      const formData = new FormData();

      formData.append("name", editForm.name || "");
      formData.append("about", editForm.about || "");
      formData.append("price", String(Number(editForm.price || 0)));
      formData.append(
        "availability",
        editForm.available ? "available" : "unavailable"
      );

      const instructions = (editForm.instructionsText || "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      formData.append("instructions", JSON.stringify(instructions));

      const formattedSlots = slotsToFormattedStrings(editForm.slots);
      formData.append("slots", JSON.stringify(formattedSlots));

      if (editForm.imageFile) {
        formData.append("image", editForm.imageFile);
      }

      const response = await fetch(
        `${API_BASE}/api/services/${editForm.id}`,
        {
          method: "PUT",
          body: formData,
        }
      );

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        console.error("Save failed:", body);
        addToast(body?.message || "Failed to save service", "error");
        return;
      }

      const updatedRaw = body?.data || body?.service || null;

      setServices((currentServices) =>
        currentServices.map((service) => {
          if (service.id !== editForm.id) return service;

          const updatedSlots = updatedRaw?.slots
            ? Array.isArray(updatedRaw.slots)
              ? convertSlotsForUI(updatedRaw.slots)
              : convertSlotsMapToArray(updatedRaw.slots)
            : editForm.slots;

          return {
            ...service,
            name: editForm.name,
            about: editForm.about,
            instructions,
            instructionsText: instructions.join("\n"),
            price: Number(editForm.price) || 0,
            available: Boolean(editForm.available),
            image:
              updatedRaw?.imageUrl ||
              updatedRaw?.image ||
              editForm.imagePreview ||
              service.image,
            slots: updatedSlots,
            _raw: updatedRaw || service._raw,
          };
        })
      );

      if (
        editForm.imagePreview &&
        editForm.imagePreview.startsWith("blob:")
      ) {
        URL.revokeObjectURL(editForm.imagePreview);
      }

      addToast("Service updated successfully", "success");
      setEditingId(null);
      setEditForm(null);
    } catch (error) {
      console.error("saveEdit error:", error);
      addToast("Network error while saving", "error");
    }
  }

  async function removeService(id) {
    if (!window.confirm("Are you sure you want to remove this service?")) {
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/api/services/${id}`, {
        method: "DELETE",
      });

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        console.error("Delete failed:", body);
        addToast(body?.message || "Failed to remove service", "error");
        return;
      }

      setServices((current) =>
        current.filter((service) => service.id !== id)
      );

      setOpenDetails({});
      addToast("Service removed", "success");
    } catch (error) {
      console.error("removeService error:", error);
      addToast("Network error while removing", "error");
    }
  }

  function onImageFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (editForm?.imagePreview?.startsWith("blob:")) {
      URL.revokeObjectURL(editForm.imagePreview);
    }

    const preview = URL.createObjectURL(file);

    setEditForm((previous) => ({
      ...previous,
      imagePreview: preview,
      imageFile: file,
    }));
  }

  function addNewSlot() {
    if (!editForm) return;

    const nextId =
      (editForm.slots.reduce((max, slot) => {
        const number =
          Number(String(slot.id || "0").replace(/\D/g, "")) || 0;
        return Math.max(max, number);
      }, 0) || 0) + 1;

    const newSlot = {
      id: `s-${nextId}`,
      date: todayISO,
      hour: "10",
      minute: "00",
      ampm: "AM",
      raw: "",
    };

    setEditForm((previous) => ({
      ...previous,
      slots: [...(previous.slots || []), newSlot],
    }));
  }

  function updateSlot(slotId, field, value) {
    setEditForm((previous) => {
      if (!previous) return previous;

      if (field === "date" && value && value < todayISO) {
        addToast(
          "Cannot select a past date. Choose today or a future date.",
          "error"
        );
        return previous;
      }

      const updatedSlots = (previous.slots || []).map((slot) =>
        slot.id === slotId
          ? { ...slot, [field]: value, raw: "" }
          : slot
      );

      const duplicateKey = findDuplicateInSlots(updatedSlots);

      if (duplicateKey) {
        const [date, hour, minute, ampm] = duplicateKey.split("|");

        addToast(
          `Duplicate slot detected: ${formatDateHuman(
            date
          )} — ${hour}:${minute} ${ampm}`,
          "error",
          3500,
          "top-right",
          true
        );
      }

      return {
        ...previous,
        slots: updatedSlots,
      };
    });
  }

  function removeSlot(slotId) {
    setEditForm((previous) => {
      if (!previous) return previous;

      return {
        ...previous,
        slots: previous.slots.filter((slot) => slot.id !== slotId),
      };
    });
  }

  const filtered = services
    .filter((service) =>
      service.name.toLowerCase().includes(search.trim().toLowerCase())
    )
    .filter((service) => {
      if (filterMode === "all") return true;
      if (filterMode === "available") return service.available === true;
      if (filterMode === "unavailable") return service.available === false;
      return true;
    });

  return (
    <div className={s.pageContainer}>
      {/* Header */}
      <div className={s.headerContainer}>
        <div className="w-full md:w-auto">
          <h1 className={s.headerTitle}>Services</h1>
          <p className={s.headerSubtitle}>
            Manage your services — edit, schedule slots or remove
          </p>
        </div>

        <div className={s.filterContainer}>
          <div className={s.filterButtonsContainer}>
            {[
              ["all", "All"],
              ["available", "Available"],
              ["unavailable", "Unavailable"],
            ].map(([value, label]) => (
              <button
                key={value}
                onClick={() => setFilterMode(value)}
                className={`${s.filterButton} ${
                  filterMode === value
                    ? s.filterButtonActive
                    : s.filterButtonInactive
                } ${s.cursorPointer}`}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          <div className={s.searchContainer}>
            <div className={s.searchIcon}>
              <Search className={s.searchIconSvg} />
            </div>

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search services..."
              className={s.searchInput}
            />
          </div>
        </div>
      </div>

      {/* Services grid */}
      <div className={s.servicesGrid}>
        {filtered.map((service) => {
          const isOpen = Boolean(openDetails[service.id]);
          const isEditing = editingId === service.id;

          return (
            <div key={service.id} className={s.serviceCard}>
              <div
                className={s.serviceCardContent}
                onClick={() => toggleDetails(service.id)}
              >
                <div className={s.serviceImageContainer}>
                  {service.image ? (
                    <img
                      src={service.image}
                      alt={service.name}
                      className={s.serviceImage}
                    />
                  ) : (
                    <div className={s.serviceImagePlaceholder}>
                      <ImageIcon />
                    </div>
                  )}
                </div>

                <div className={s.serviceInfoContainer}>
                  <div className={s.serviceHeader}>
                    <div className="min-w-0">
                      <h2 className={s.serviceName}>{service.name}</h2>
                      <p className={s.serviceDescription}>{service.about}</p>
                    </div>

                    <div className={s.servicePriceContainer}>
                      <div className={s.servicePrice}>₹{service.price}</div>

                      <div
                        className={`${s.availabilityBadge} ${
                          service.available
                            ? s.availabilityAvailable
                            : s.availabilityUnavailable
                        }`}
                      >
                        {service.available ? (
                          <>
                            <Check className="w-3 h-3" /> Available
                          </>
                        ) : (
                          <>
                            <X className="w-3 h-3" /> Unavailable
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className={s.slotsInfo}>
                    <Calendar className="w-4 h-4" />
                    <span>
                      {service.slots.length} slot
                      {service.slots.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                </div>

                <div className={s.chevronContainer}>
                  <ChevronDown
                    className={`${s.chevronIcon} ${
                      isOpen ? s.chevronOpen : s.chevronClosed
                    }`}
                  />
                </div>
              </div>

              <div
                className={`${s.detailsContainer} ${
                  isOpen ? s.block : s.hidden
                }`}
              >
                {isEditing && editForm ? (
                  <div
                    className={s.editForm}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className={s.editImageContainer}>
                      <div className={s.editImagePreview}>
                        {editForm.imagePreview ? (
                          <img
                            src={editForm.imagePreview}
                            alt="Service preview"
                            className={s.serviceImage}
                          />
                        ) : (
                          <div className={s.serviceImagePlaceholder}>
                            <ImageIcon />
                          </div>
                        )}
                      </div>

                      <div className={s.editFormFields}>
                        <input
                          className={s.inputBase}
                          value={editForm.name}
                          onChange={(event) =>
                            setEditForm((previous) => ({
                              ...previous,
                              name: event.target.value,
                            }))
                          }
                          placeholder="Service name"
                        />

                        <input
                          className={`${s.inputBase} mt-1`}
                          value={editForm.price}
                          onChange={(event) =>
                            setEditForm((previous) => ({
                              ...previous,
                              price: event.target.value,
                            }))
                          }
                          type="number"
                          min="0"
                          placeholder="Price"
                        />

                        <div className={s.availabilitySelectContainer}>
                          <label className={s.availabilityLabel}>
                            Availability
                          </label>

                          <select
                            value={editForm.available ? "true" : "false"}
                            onChange={(event) =>
                              setEditForm((previous) => ({
                                ...previous,
                                available: event.target.value === "true",
                              }))
                            }
                            className={s.availabilitySelect}
                          >
                            <option value="true">Available</option>
                            <option value="false">Unavailable</option>
                          </select>
                        </div>

                        <div className={s.fileInputContainer}>
                          <label className={s.fileInputLabel}>
                            Change image
                          </label>

                          <input
                            ref={fileRef}
                            onChange={onImageFileChange}
                            type="file"
                            accept="image/*"
                            className={s.fileInput}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className={s.formLabel}>About</label>
                      <textarea
                        className={`${s.inputBase} ${s.textarea}`}
                        value={editForm.about}
                        onChange={(event) =>
                          setEditForm((previous) => ({
                            ...previous,
                            about: event.target.value,
                          }))
                        }
                      />
                    </div>

                    <div>
                      <label className={s.formLabel}>
                        Instructions (one per line)
                      </label>
                      <textarea
                        className={`${s.inputBase} ${s.textareaInstructions}`}
                        value={editForm.instructionsText}
                        onChange={(event) =>
                          setEditForm((previous) => ({
                            ...previous,
                            instructionsText: event.target.value,
                          }))
                        }
                      />
                    </div>

                    <div>
                      <div className={s.slotsHeader}>
                        <label className={s.formLabelSmall}>Slots</label>

                        <button
                          onClick={addNewSlot}
                          type="button"
                          className={`${s.addSlotButton} ${s.cursorPointer}`}
                        >
                          <Plus className="w-4 h-4" /> Add slot
                        </button>
                      </div>

                      <div className={s.slotsContainer}>
                        {(editForm.slots || []).map((slot) => (
                          <div key={slot.id} className={s.slotRow}>
                            <input
                              type="date"
                              value={slot.date}
                              onChange={(event) =>
                                updateSlot(slot.id, "date", event.target.value)
                              }
                              required
                              min={todayISO}
                              className={s.slotDateInput}
                            />

                            <div className={s.slotTimeContainer}>
                              <select
                                value={slot.hour}
                                onChange={(event) =>
                                  updateSlot(slot.id, "hour", event.target.value)
                                }
                                required
                                className={s.slotSelect}
                              >
                                {Array.from({ length: 12 }, (_, index) => (
                                  <option
                                    key={index + 1}
                                    value={String(index + 1)}
                                  >
                                    {index + 1}
                                  </option>
                                ))}
                              </select>

                              <select
                                value={slot.minute}
                                onChange={(event) =>
                                  updateSlot(
                                    slot.id,
                                    "minute",
                                    event.target.value
                                  )
                                }
                                required
                                className={s.slotSelect}
                              >
                                {Array.from({ length: 60 }, (_, index) => (
                                  <option
                                    key={index}
                                    value={String(index).padStart(2, "0")}
                                  >
                                    {String(index).padStart(2, "0")}
                                  </option>
                                ))}
                              </select>

                              <select
                                value={slot.ampm}
                                onChange={(event) =>
                                  updateSlot(slot.id, "ampm", event.target.value)
                                }
                                required
                                className={s.slotSelect}
                              >
                                <option value="AM">AM</option>
                                <option value="PM">PM</option>
                              </select>
                            </div>

                            <div className="shrink-0">
                              <button
                                type="button"
                                onClick={() => removeSlot(slot.id)}
                                className={s.removeSlotButton}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={s.formActions}>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className={s.cancelButton}
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={saveEdit}
                        className={s.saveButton}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={s.viewSection}>
                    <div>
                      <h3 className={s.viewSectionTitle}>About</h3>
                      <p className={s.viewSectionContent}>{service.about}</p>
                    </div>

                    <div>
                      <h3 className={s.viewSectionTitle}>Instructions</h3>
                      <ul className={s.instructionsList}>
                        {service.instructions.map((instruction, index) => (
                          <li key={index}>{instruction}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className={s.viewSectionTitle}>Slots</h3>

                      <div className={s.slotsList}>
                        {service.slots.length === 0 ? (
                          <div className={s.noSlotsMessage}>
                            No slots scheduled
                          </div>
                        ) : (
                          sortSlotsForDisplay(service.slots).map((slot) => (
                            <div key={slot.id} className={s.slotItem}>
                              <Calendar className={s.slotIcon} />
                              <div>
                                <div>
                                  {formatDateHuman(slot.date)} — {slot.hour}:
                                  {String(slot.minute).padStart(2, "0")}{" "}
                                  {slot.ampm}
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className={s.viewActions}>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          startEdit(service);
                        }}
                        className={`${s.editButton} ${s.cursorPointer}`}
                      >
                        <Edit2 className="w-4 h-4 text-emerald-600" />
                        <span className={s.textEmerald700}>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          removeService(service.id);
                        }}
                        className={`${s.removeButton} ${s.cursorPointer}`}
                      >
                        <Trash2 className="w-4 h-4" /> Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className={s.emptyState}>No services match your search.</div>
      )}

      {/* Top-right toast notifications */}
      <div className={s.toastContainerTop}>
        {toasts
          .filter((toast) => toast.position === "top-right")
          .map((toast) => (
            <div
              key={toast.id}
              className={`${s.toast} ${
                toast.animated ? s.toastAnimated : ""
              }`}
            >
              <div
                className={`${s.toastInner} ${
                  toast.type === "success" ? s.toastSuccess : s.toastError
                }`}
              >
                <div className={s.toastContent}>
                  <div
                    className={
                      toast.type === "success"
                        ? s.toastIconSuccess
                        : s.toastIconError
                    }
                  >
                    {toast.type === "success" ? (
                      <Check className={s.toastIconSvg} />
                    ) : (
                      <X className={s.toastIconSvg} />
                    )}
                  </div>

                  <div className={s.toastMessage}>{toast.message}</div>

                  <button
                    type="button"
                    onClick={() =>
                      setToasts((current) =>
                        current.filter((item) => item.id !== toast.id)
                      )
                    }
                    className={s.toastCloseButton}
                  >
                    <X className={s.toastCloseIcon} />
                  </button>
                </div>
              </div>
            </div>
          ))}
      </div>

      {/* Bottom-right toast notifications */}
      <div className={s.toastContainerBottom}>
        {toasts
          .filter((toast) => toast.position === "bottom-right")
          .map((toast) => (
            <div key={toast.id} className={s.toast}>
              <div
                className={`${s.toastInner} ${
                  toast.type === "success" ? s.toastSuccess : s.toastError
                }`}
              >
                <div className={s.toastContent}>
                  <div
                    className={
                      toast.type === "success"
                        ? s.toastIconSuccess
                        : s.toastIconError
                    }
                  >
                    {toast.type === "success" ? (
                      <Check className={s.toastIconSvg} />
                    ) : (
                      <X className={s.toastIconSvg} />
                    )}
                  </div>

                  <div className={s.toastMessage}>{toast.message}</div>

                  <button
                    type="button"
                    onClick={() =>
                      setToasts((current) =>
                        current.filter((item) => item.id !== toast.id)
                      )
                    }
                    className={s.toastCloseButton}
                  >
                    <X className={s.toastCloseIcon} />
                  </button>
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}