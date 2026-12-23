import React, { useState, useEffect, useMemo } from "react";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { GrEdit } from "react-icons/gr";
import { MdDelete, MdAdd } from "react-icons/md";
import { FaExternalLinkAlt } from "react-icons/fa";
import { useSelector, useDispatch } from "react-redux";
import Header from "../../components/Header";
import CreateEmployee from "../../components/CreateEmployee";
import Modal from "../../components/Modal";
import {
  fetchEmployees,
  deleteEmployee,
} from "../../features/hr/employeeSlice";
axios.defaults.withCredentials = true;

const Employee = () => {
  const [createModal, setCreateModal] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [editId, setEditId] = useState("");
  const { user } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Active");
  const employees = useSelector((state) => state.employee.all);
  useEffect(() => {
    dispatch(fetchEmployees());
  }, [dispatch]);

  const navigate = useNavigate();

  const handleEdit = (userId) => {
    setEditModal(true);
    setEditId(userId);
  };

  const filtered = useMemo(() => {
    return employees?.filter((employee) => {
      const matchesSearch = !search
        ? true
        : employee?.name?.toLowerCase().includes(search.toLowerCase());

      const matchesStatus = !statusFilter
        ? true
        : employee?.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [employees, search, statusFilter]);

  const handleDelete = async (id) => {
    try {
      await dispatch(deleteEmployee({ id }));
      toast.success("Employee deleted successfully");
    } catch (error) {
      console.error(error);
      toast.error("Failed to delete employee");
    }
  };

  return (
    <div>
      <div className="overflow-x-auto">
        <Header category="Page" title="Employee's" />
        <div className="w-full mx-auto mb-4 text-gray-700 p-1 flex flex-row justify-between items-center">
          <h2 className="text-lg text-wrap sm:text-md md:text-lg lg:text-xl text-green-600 mr-4 pr-4">
            Total Employee: {employees?.length}
          </h2>
          <button
            onClick={() => setCreateModal(true)}
            className="bg-green-500 rounded-full text-white px-2 py-2 sm:mt-0"
          >
            <MdAdd className="text-xl" />
          </button>
        </div>
        <div className=" flex flex-row justify-between items-center gap-4">
          <div className="flex-1 bg-white border rounded-xl p-2 mb-6 shadow-sm ">
            <input
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full outline-none text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border rounded-xl p-2 mb-6 shadow-sm text-sm"
          >
            <option value="">All</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Resigned">Resigned</option>
          </select>
        </div>

        <div
          className="overflow-x-auto mb-8"
          style={{
            scrollbarWidth: "none",
            "-ms-overflow-style": "none",
          }}
        >
          <table className="w-full whitespace-nowrap bg-white divide-y divide-gray-300 overflow-hidden">
            <thead className="text-sm uppercase bg-gray-200 ">
              <tr className="text-gray-800  text-left">
                <th
                  scope="col"
                  className="font-semibold text-sm uppercase px-6 py-4 "
                >
                  User Name
                </th>
                <th
                  scope="col"
                  className="font-semibold text-sm uppercase px-6 py-4 "
                >
                  Email
                </th>
                <th
                  scope="col"
                  className="font-semibold text-sm uppercase px-6 py-4 "
                >
                  Contact No
                </th>
                <th
                  scope="col"
                  className="font-semibold text-sm uppercase px-6 py-4 "
                >
                  Employee Id
                </th>
                <th
                  scope="col"
                  className="font-semibold text-sm uppercase px-6 py-4 "
                >
                  Department
                </th>
                <th
                  scope="col"
                  className="font-semibold text-sm uppercase px-6 py-4 "
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filtered?.map((employee, index) => (
                <tr key={index} className="bg-white border-b hover:bg-gray-50">
                  <td className="px-6 py-4">{employee?.name}</td>
                  <td className="px-6 py-4">{employee?.email}</td>
                  <td className="px-6 py-4">{employee?.whatsapp}</td>
                  <td className="px-6 py-4">
                    {employee?.employeeID
                      ? employee?.employeeID
                      : employee?.employeeNo}
                  </td>
                  <td className="px-6 py-4">{employee?.department}</td>
                  <td className="px-6 py-4">
                    {/* <button onClick={() => handleRedirect(employee._id)} className="mr-2">
                      <FaExternalLinkAlt className='text-blue-500 hover:text-blue-800 text-lg' />
                    </button> */}
                    <button
                      className=" mr-2"
                      onClick={() => handleEdit(employee?._id)}
                    >
                      <GrEdit className="text-blue-500 hover:text-blue-800 text-lg" />
                    </button>
                    <button
                      onClick={() => handleDelete(employee?._id)}
                      className="mr-2"
                    >
                      <MdDelete className="text-red-500 hover:text-red-600 text-xl" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Toaster position="top-right" reverseOrder={false} />
      </div>
      {/* Employee Modal */}
      <Modal
        isOpen={createModal}
        onClose={() => setCreateModal(false)}
        head="Create Employee"
      >
        <CreateEmployee onClose={() => setCreateModal(false)} />
      </Modal>
      <Modal
        isOpen={editModal}
        onClose={() => setEditModal(false)}
        head="Update Employee"
      >
        <CreateEmployee onClose={() => setEditModal(false)} isEdit={editId} />
      </Modal>
    </div>
  );
};

export default Employee;
