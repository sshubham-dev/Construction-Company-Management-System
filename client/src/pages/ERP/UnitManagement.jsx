import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import Modal from "../../components/Modal";

const DIMENSIONS = [
  "QUANTITY",
  "WEIGHT",
  "LENGTH",
  "AREA",
  "VOLUME",
  "TIME",
  "PACKAGING",
  "OTHER",
];

const initialForm = {
  name: "",
  code: "",
  dimension: "QUANTITY",
  description: "",
};

const UnitManagement = () => {
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [dimensionFilter, setDimensionFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("true");

  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(initialForm);

  const fetchUnits = async () => {
    try {
      setLoading(true);

      const response = await axios.get("/api/v1/stock-item/units");

      setUnits(Array.isArray(response.data.data) ? response.data.data : []);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load units.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnits();
  }, []);

  const filteredUnits = useMemo(() => {
    return units.filter((unit) => {
      const searchMatch =
        unit.name?.toLowerCase().includes(search.toLowerCase()) ||
        unit.code?.toLowerCase().includes(search.toLowerCase());

      const dimensionMatch =
        !dimensionFilter || unit.dimension === dimensionFilter;

      const statusMatch =
        statusFilter === "" ? true : String(unit.isActive) === statusFilter;

      return searchMatch && dimensionMatch && statusMatch;
    });
  }, [units, search, dimensionFilter, statusFilter]);

  const openCreateModal = () => {
    setEditId(null);
    setForm(initialForm);
    setModalOpen(true);
  };

  const openEditModal = (unit) => {
    setEditId(unit._id);
    setForm({
      name: unit.name || "",
      code: unit.code || "",
      dimension: unit.dimension || "QUANTITY",
      description: unit.description || "",
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditId(null);
    setForm(initialForm);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: name === "code" ? value.toUpperCase() : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.name.trim() || !form.code.trim() || !form.dimension) {
      toast.error("Please fill all required fields.");
      return;
    }

    try {
      setSaving(true);

      if (editId) {
        await axios.put(`/api/v1/stock-item/units/${editId}`, form);
        toast.success("Unit updated successfully.");
      } else {
        await axios.post("/api/v1/stock-item/units", form);
        toast.success("Unit created successfully.");
      }

      closeModal();
      await fetchUnits();
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save unit.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (unit) => {
    if (!window.confirm(`Deactivate unit "${unit.name}"?`)) return;

    try {
      await axios.patch(`/api/v1/stock-item/units/${unit._id}/deactivate`);

      toast.success("Unit deactivated successfully.");
      await fetchUnits();
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to deactivate unit.",
      );
    }
  };

  return (
    <div className="p-3 space-y-4">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">
            Unit Management
          </h2>
          <p className="text-sm text-gray-500">
            Manage measurement units used in inventory items.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm"
        >
          + Add Unit
        </button>
      </div>

      {/* FILTERS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          type="text"
          placeholder="Search unit name or code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200"
        />

        <select
          value={dimensionFilter}
          onChange={(e) => setDimensionFilter(e.target.value)}
          className="border rounded-md px-3 py-2 text-sm bg-white"
        >
          <option value="">All Dimensions</option>
          {DIMENSIONS.map((dimension) => (
            <option key={dimension} value={dimension}>
              {dimension}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border rounded-md px-3 py-2 text-sm bg-white"
        >
          <option value="true">Active Units</option>
          <option value="false">Inactive Units</option>
          <option value="">All Units</option>
        </select>
      </div>

      {/* SUMMARY */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Total Units</p>
          <p className="text-xl font-semibold">{units.length}</p>
        </div>

        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Active Units</p>
          <p className="text-xl font-semibold">
            {units.filter((unit) => unit.isActive).length}
          </p>
        </div>
      </div>

      {/* TABLE */}
      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-3 text-left">Unit Name</th>
              <th className="p-3 text-left">Code</th>
              <th className="p-3 text-left">Dimension</th>
              <th className="p-3 text-left">Description</th>
              <th className="p-3 text-center">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan="6" className="p-6 text-center">
                  Loading units...
                </td>
              </tr>
            ) : filteredUnits.length === 0 ? (
              <tr>
                <td colSpan="6" className="p-6 text-center text-gray-500">
                  No units found.
                </td>
              </tr>
            ) : (
              filteredUnits.map((unit) => (
                <tr key={unit._id} className="border-t hover:bg-gray-50">
                  <td className="p-3 font-medium">{unit.name}</td>

                  <td className="p-3 font-mono">{unit.code}</td>

                  <td className="p-3">{unit.dimension}</td>

                  <td className="p-3 text-gray-600">
                    {unit.description || "-"}
                  </td>

                  <td className="p-3 text-center">
                    <span
                      className={`px-2 py-1 rounded text-xs ${
                        unit.isActive
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {unit.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td className="p-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => openEditModal(unit)}
                      className="text-blue-600 mr-3"
                    >
                      Edit
                    </button>

                    {unit.isActive && (
                      <button
                        onClick={() => handleDeactivate(unit)}
                        className="text-red-600"
                      >
                        Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-gray-500">
        Showing {filteredUnits.length} of {units.length} units.
      </p>

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <Modal
          onClose={() => {
            setModalOpen(false);
          }}
          isOpen={modalOpen}
        >
          <div>
            <div className="border-b">
              <h3 className="font-semibold text-gray-800">
                {editId ? "Edit Unit" : "Create Unit"}
              </h3>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  Unit Name *
                </label>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Example: Kilogram"
                  className="w-full border rounded-md px-3 py-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Unit Code *
                </label>
                <input
                  name="code"
                  value={form.code}
                  onChange={handleChange}
                  placeholder="Example: KG"
                  className="w-full border rounded-md px-3 py-2 text-sm uppercase"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Dimension *
                </label>
                <select
                  name="dimension"
                  value={form.dimension}
                  onChange={handleChange}
                  className="w-full border rounded-md px-3 py-2 text-sm bg-white"
                  required
                >
                  {DIMENSIONS.map((dimension) => (
                    <option key={dimension} value={dimension}>
                      {dimension}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Description
                </label>
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  rows={3}
                  placeholder="Optional description..."
                  className="w-full border rounded-md px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="border px-4 py-2 rounded-md text-sm"
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-blue-600 text-white px-5 py-2 rounded-md text-sm disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editId
                      ? "Update Unit"
                      : "Create Unit"}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default UnitManagement;
