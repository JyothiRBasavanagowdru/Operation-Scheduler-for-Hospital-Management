import { auth, db } from './firebase-config.js';
import { 
    collection, 
    addDoc, 
    query, 
    where, 
    getDocs,
    updateDoc,
    deleteDoc,
    doc,
    orderBy,
    serverTimestamp,
    onSnapshot
} from 'firebase/firestore';
import { 
    signInWithPopup, 
    GoogleAuthProvider, 
    signOut,
    onAuthStateChanged 
} from 'firebase/auth';
import Swal from 'sweetalert2';

// Initialize components
let calendar;
let currentUser = null;
let operationTheaters = [];
let doctors = [];
let surgeries = [];

// Initialize Bootstrap modal instances
let addOTModal, addDoctorModal;

// DOM Elements
document.addEventListener('DOMContentLoaded', () => {
    // Initialize modals
    addOTModal = new bootstrap.Modal(document.getElementById('addOTModal'));
    addDoctorModal = new bootstrap.Modal(document.getElementById('addDoctorModal'));
    
    // Initialize calendar
    initializeCalendar();
    
    // Set up event listeners
    setupEventListeners();
    
    // Initialize authentication
    initializeAuth();
    
    // Load initial data
    loadOperationTheaters();
    loadDoctors();
    loadSurgeries();
    
    // Set today's date in surgery form
    document.getElementById('surgeryDate').valueAsDate = new Date();
});

function initializeCalendar() {
    const calendarEl = document.getElementById('calendar');
    calendar = new FullCalendar.Calendar(calendarEl, {
        initialView: 'timeGridWeek',
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay'
        },
        slotMinTime: '08:00:00',
        slotMaxTime: '20:00:00',
        allDaySlot: false,
        slotDuration: '00:30:00',
        selectable: true,
        selectMirror: true,
        editable: true,
        dayMaxEvents: true,
        weekends: true,
        
        // Handle date selection
        select: (info) => {
            handleCalendarSelect(info);
        },
        
        // Handle event click
        eventClick: (info) => {
            handleEventClick(info);
        },
        
        // Handle event drop (drag & drop)
        eventDrop: (info) => {
            handleEventDrop(info);
        },
        
        // Handle event resize
        eventResize: (info) => {
            handleEventResize(info);
        },
        
        // Custom event rendering
        eventDidMount: (info) => {
            // Add custom tooltips
            info.el.setAttribute('title', 
                `${info.event.title}\nOT: ${info.event.extendedProps.otNumber}\nSurgeon: ${info.event.extendedProps.surgeon}`
            );
        }
    });
    
    calendar.render();
}

function setupEventListeners() {
    // Authentication
    document.getElementById('loginBtn').addEventListener('click', handleLogin);
    
    // Navigation
    document.getElementById('dashboardBtn').addEventListener('click', showDashboard);
    
    // Calendar controls
    document.getElementById('calendarToday').addEventListener('click', () => calendar.today());
    document.getElementById('calendarPrev').addEventListener('click', () => calendar.prev());
    document.getElementById('calendarNext').addEventListener('click', () => calendar.next());
    
    // Forms
    document.getElementById('surgeryForm').addEventListener('submit', handleSurgerySubmit);
    document.getElementById('saveOTBtn').addEventListener('click', handleOTSubmit);
    document.getElementById('saveDoctorBtn').addEventListener('click', handleDoctorSubmit);
    
    // Add buttons
    document.querySelector('[data-bs-target="#addOTModal"]').addEventListener('click', () => {
        document.getElementById('otForm').reset();
    });
    
    // Add doctor button (you'll need to add this to your HTML)
    const addDoctorBtn = document.createElement('button');
    addDoctorBtn.className = 'btn btn-sm btn-light float-end';
    addDoctorBtn.innerHTML = '<i class="bi bi-plus"></i>';
    addDoctorBtn.setAttribute('data-bs-toggle', 'modal');
    addDoctorBtn.setAttribute('data-bs-target', '#addDoctorModal');
    document.querySelector('#doctorList .card-header').appendChild(addDoctorBtn);
}

function initializeAuth() {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            document.getElementById('authSection').innerHTML = `
                <div class="dropdown">
                    <button class="btn btn-light dropdown-toggle" type="button" data-bs-toggle="dropdown">
                        <img src="${user.photoURL || 'https://via.placeholder.com/30'}" 
                             class="rounded-circle me-2" width="30" height="30">
                        ${user.displayName || user.email}
                    </button>
                    <ul class="dropdown-menu">
                        <li><a class="dropdown-item" href="#" id="logoutBtn">Logout</a></li>
                    </ul>
                </div>
            `;
            document.getElementById('logoutBtn').addEventListener('click', handleLogout);
        } else {
            currentUser = null;
            document.getElementById('authSection').innerHTML = `
                <button class="btn btn-light" id="loginBtn">
                    <i class="bi bi-box-arrow-in-right"></i> Login
                </button>
            `;
            document.getElementById('loginBtn').addEventListener('click', handleLogin);
        }
    });
}

async function handleLogin() {
    const provider = new GoogleAuthProvider();
    try {
        await signInWithPopup(auth, provider);
        Swal.fire('Success', 'Logged in successfully', 'success');
    } catch (error) {
        Swal.fire('Error', error.message, 'error');
    }
}

async function handleLogout() {
    try {
        await signOut(auth);
        Swal.fire('Success', 'Logged out successfully', 'success');
    } catch (error) {
        Swal.fire('Error', error.message, 'error');
    }
}

async function loadOperationTheaters() {
    try {
        const q = query(collection(db, 'operationTheaters'));
        const snapshot = await getDocs(q);
        
        operationTheaters = [];
        snapshot.forEach(doc => {
            operationTheaters.push({
                id: doc.id,
                ...doc.data()
            });
        });
        
        displayOperationTheaters();
        populateOTSelect();
    } catch (error) {
        console.error('Error loading OTs:', error);
    }
}

function displayOperationTheaters() {
    const container = document.getElementById('otListContainer');
    container.innerHTML = '';
    
    operationTheaters.forEach(ot => {
        const isAvailable = checkOTAvailability(ot);
        const item = document.createElement('a');
        item.href = '#';
        item.className = 'list-group-item list-group-item-action d-flex justify-content-between align-items-center';
        item.innerHTML = `
            <div>
                <strong>OT ${ot.number}</strong><br>
                <small>${ot.specialization}</small>
            </div>
            <span class="badge ${isAvailable ? 'badge-available' : 'badge-busy'}">
                ${isAvailable ? 'Available' : 'In Use'}
            </span>
        `;
        
        item.addEventListener('click', (e) => {
            e.preventDefault();
            showOTDetails(ot);
        });
        
        container.appendChild(item);
    });
}

function checkOTAvailability(ot) {
    // Check if OT is currently in use
    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
    
    // Check against scheduled surgeries
    const ongoingSurgery = surgeries.find(s => 
        s.otId === ot.id &&
        s.status === 'scheduled' &&
        isTimeInRange(currentTime, s.startTime, s.endTime)
    );
    
    return !ongoingSurgery;
}

function isTimeInRange(current, start, end) {
    return current >= start && current <= end;
}

function populateOTSelect() {
    const select = document.getElementById('otSelect');
    select.innerHTML = '<option value="">Select OT</option>';
    
    operationTheaters.forEach(ot => {
        const option = document.createElement('option');
        option.value = ot.id;
        option.textContent = `OT ${ot.number} - ${ot.specialization}`;
        select.appendChild(option);
    });
}

async function loadDoctors() {
    try {
        const q = query(collection(db, 'doctors'));
        const snapshot = await getDocs(q);
        
        doctors = [];
        snapshot.forEach(doc => {
            doctors.push({
                id: doc.id,
                ...doc.data()
            });
        });
        
        displayDoctors();
        populateDoctorSelect();
    } catch (error) {
        console.error('Error loading doctors:', error);
    }
}

function displayDoctors() {
    const container = document.getElementById('doctorListContainer');
    container.innerHTML = '';
    
    doctors.forEach(doctor => {
        const isAvailable = checkDoctorAvailability(doctor);
        const item = document.createElement('a');
        item.href = '#';
        item.className = 'list-group-item list-group-item-action d-flex justify-content-between align-items-center';
        item.innerHTML = `
            <div>
                <strong>Dr. ${doctor.name}</strong><br>
                <small>${doctor.specialization}</small>
            </div>
            <span class="badge ${isAvailable ? 'badge-available' : 'badge-busy'}">
                ${isAvailable ? 'Available' : 'In Surgery'}
            </span>
        `;
        
        item.addEventListener('click', (e) => {
            e.preventDefault();
            showDoctorDetails(doctor);
        });
        
        container.appendChild(item);
    });
}

function checkDoctorAvailability(doctor) {
    // Check if doctor is currently in surgery
    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
    
    const inSurgery = surgeries.find(s => 
        s.surgeonId === doctor.id &&
        s.status === 'scheduled' &&
        isTimeInRange(currentTime, s.startTime, s.endTime)
    );
    
    return !inSurgery;
}

function populateDoctorSelect() {
    const select = document.getElementById('surgeonSelect');
    select.innerHTML = '<option value="">Select Surgeon</option>';
    
    doctors.forEach(doctor => {
        const option = document.createElement('option');
        option.value = doctor.id;
        option.textContent = `Dr. ${doctor.name} - ${doctor.specialization}`;
        select.appendChild(option);
    });
}

async function loadSurgeries() {
    try {
        const q = query(collection(db, 'surgeries'), orderBy('scheduledTime', 'desc'));
        const snapshot = await getDocs(q);
        
        surgeries = [];
        snapshot.forEach(doc => {
            surgeries.push({
                id: doc.id,
                ...doc.data()
            });
        });
        
        updateCalendar();
        updateTodaySchedule();
        updateStats();
    } catch (error) {
        console.error('Error loading surgeries:', error);
    }
}

function updateCalendar() {
    calendar.removeAllEvents();
    
    surgeries.forEach(surgery => {
        const ot = operationTheaters.find(ot => ot.id === surgery.otId);
        const doctor = doctors.find(d => d.id === surgery.surgeonId);
        
        calendar.addEvent({
            id: surgery.id,
            title: `${surgery.patientName} - ${surgery.type}`,
            start: surgery.startDateTime,
            end: surgery.endDateTime,
            backgroundColor: getEventColor(surgery),
            borderColor: getEventColor(surgery),
            textColor: '#ffffff',
            extendedProps: {
                otNumber: ot ? ot.number : 'Unknown',
                surgeon: doctor ? doctor.name : 'Unknown',
                status: surgery.status,
                priority: surgery.priority
            }
        });
    });
}

function getEventColor(surgery) {
    switch(surgery.priority) {
        case 'emergency':
            return '#e74c3c';
        case 'urgent':
            return '#f39c12';
        default:
            return '#3498db';
    }
}

function updateTodaySchedule() {
    const container = document.getElementById('todaySchedule');
    const today = new Date().toDateString();
    
    const todaySurgeries = surgeries.filter(s => 
        new Date(s.startDateTime).toDateString() === today
    ).sort((a, b) => new Date(a.startDateTime) - new Date(b.startDateTime));
    
    if (todaySurgeries.length === 0) {
        container.innerHTML = '<p class="text-muted text-center">No surgeries scheduled for today</p>';
        return;
    }
    
    container.innerHTML = todaySurgeries.map(surgery => {
        const startTime = new Date(surgery.startDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const endTime = new Date(surgery.endDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const doctor = doctors.find(d => d.id === surgery.surgeonId);
        const ot = operationTheaters.find(ot => ot.id === surgery.otId);
        
        return `
            <div class="schedule-item ${surgery.priority}">
                <div class="schedule-time">${startTime} - ${endTime}</div>
                <div class="schedule-title">${surgery.patientName}</div>
                <div class="schedule-details">
                    <i class="bi bi-person-badge"></i> Dr. ${doctor ? doctor.name : 'Unknown'}<br>
                    <i class="bi bi-door-open"></i> OT ${ot ? ot.number : 'Unknown'}<br>
                    <i class="bi bi-tag"></i> ${surgery.type}
                </div>
                <div class="mt-2">
                    <span class="badge bg-${getStatusBadgeColor(surgery.status)}">${surgery.status}</span>
                    <span class="badge bg-${getPriorityBadgeColor(surgery.priority)}">${surgery.priority}</span>
                </div>
            </div>
        `;
    }).join('');
}

function getStatusBadgeColor(status) {
    switch(status) {
        case 'completed': return 'success';
        case 'cancelled': return 'danger';
        default: return 'primary';
    }
}

function getPriorityBadgeColor(priority) {
    switch(priority) {
        case 'emergency': return 'danger';
        case 'urgent': return 'warning';
        default: return 'info';
    }
}

function updateStats() {
    const today = new Date().toDateString();
    const todaySurgeries = surgeries.filter(s => 
        new Date(s.startDateTime).toDateString() === today
    );
    
    document.getElementById('totalSurgeries').textContent = todaySurgeries.length;
    document.getElementById('completedSurgeries').textContent = 
        todaySurgeries.filter(s => s.status === 'completed').length;
    document.getElementById('pendingSurgeries').textContent = 
        todaySurgeries.filter(s => s.status === 'scheduled').length;
}

async function handleSurgerySubmit(e) {
    e.preventDefault();
    
    if (!currentUser) {
        Swal.fire('Error', 'Please login first', 'error');
        return;
    }
    
    const formData = {
        patientName: document.getElementById('patientName').value,
        type: document.getElementById('surgeryType').value,
        date: document.getElementById('surgeryDate').value,
        duration: parseFloat(document.getElementById('duration').value),
        otId: document.getElementById('otSelect').value,
        surgeonId: document.getElementById('surgeonSelect').value,
        startTime: document.getElementById('startTime').value,
        priority: document.getElementById('priority').value,
        status: 'scheduled'
    };
    
    // Check for conflicts
    if (await checkForConflicts(formData)) {
        Swal.fire('Conflict', 'This time slot conflicts with existing surgery', 'warning');
        return;
    }
    
    // Calculate end time
    const startDateTime = new Date(`${formData.date}T${formData.startTime}`);
    const endDateTime = new Date(startDateTime.getTime() + formData.duration * 60 * 60 * 1000);
    
    try {
        await addDoc(collection(db, 'surgeries'), {
            ...formData,
            startDateTime: startDateTime.toISOString(),
            endDateTime: endDateTime.toISOString(),
            scheduledBy: currentUser.uid,
            scheduledAt: serverTimestamp(),
            lastUpdated: serverTimestamp()
        });
        
        Swal.fire('Success', 'Surgery scheduled successfully', 'success');
        document.getElementById('surgeryForm').reset();
        document.getElementById('surgeryDate').valueAsDate = new Date();
        
        // Reload surgeries
        loadSurgeries();
    } catch (error) {
        Swal.fire('Error', error.message, 'error');
    }
}

async function checkForConflicts(newSurgery) {
    const startDateTime = new Date(`${newSurgery.date}T${newSurgery.startTime}`);
    const endDateTime = new Date(startDateTime.getTime() + newSurgery.duration * 60 * 60 * 1000);
    
    // Check OT availability
    const otConflict = surgeries.some(surgery => 
        surgery.otId === newSurgery.otId &&
        surgery.status === 'scheduled' &&
        dateRangesOverlap(
            new Date(surgery.startDateTime),
            new Date(surgery.endDateTime),
            startDateTime,
            endDateTime
        )
    );
    
    // Check surgeon availability
    const surgeonConflict = surgeries.some(surgery => 
        surgery.surgeonId === newSurgery.surgeonId &&
        surgery.status === 'scheduled' &&
        dateRangesOverlap(
            new Date(surgery.startDateTime),
            new Date(surgery.endDateTime),
            startDateTime,
            endDateTime
        )
    );
    
    return otConflict || surgeonConflict;
}

function dateRangesOverlap(start1, end1, start2, end2) {
    return start1 < end2 && start2 < end1;
}

async function handleOTSubmit() {
    const otData = {
        number: document.getElementById('otNumber').value,
        specialization: document.getElementById('otSpecialization').value,
        equipment: document.getElementById('otEquipment').value,
        startTime: document.getElementById('otStartTime').value,
        endTime: document.getElementById('otEndTime').value,
        status: 'active',
        createdAt: serverTimestamp()
    };
    
    try {
        await addDoc(collection(db, 'operationTheaters'), otData);
        addOTModal.hide();
        Swal.fire('Success', 'Operation Theater added successfully', 'success');
        loadOperationTheaters();
    } catch (error) {
        Swal.fire('Error', error.message, 'error');
    }
}

async function handleDoctorSubmit() {
    const workingDays = [];
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(day => {
        if (document.getElementById(`day${day}`).checked) {
            workingDays.push(day);
        }
    });
    
    const doctorData = {
        name: document.getElementById('doctorName').value,
        specialization: document.getElementById('doctorSpecialization').value,
        weeklyHours: parseInt(document.getElementById('weeklyHours').value),
        workingDays: workingDays,
        status: 'active',
        createdAt: serverTimestamp()
    };
    
    try {
        await addDoc(collection(db, 'doctors'), doctorData);
        addDoctorModal.hide();
        Swal.fire('Success', 'Doctor added successfully', 'success');
        loadDoctors();
    } catch (error) {
        Swal.fire('Error', error.message, 'error');
    }
}

function handleCalendarSelect(info) {
    document.getElementById('surgeryDate').value = info.startStr.split('T')[0];
    document.getElementById('startTime').value = info.startStr.split('T')[1].substring(0, 5);
    
    // Scroll to form
    document.getElementById('surgeryForm').scrollIntoView({ behavior: 'smooth' });
}

function handleEventClick(info) {
    const surgery = surgeries.find(s => s.id === info.event.id);
    
    if (surgery) {
        Swal.fire(
            title: 'Surgery Details',
            html: `
                <div class="text-start">
                    <p><strong>Patient:</strong> ${surgery.patientName}</p>
                    <p><strong>Type:</strong> ${surgery.type}</p>
                    <p><strong>Doctor:</strong> Dr. ${getDoctorName(surgery.surgeonId)}</p>
                    <p><strong>OT:</strong> ${getOTNumber(surgery.otId)}</p>
                    <p><strong>Time:</strong> ${formatDateTime(surgery.startDateTime)}</p>
                    <p><strong>Duration:</strong> ${surgery.duration} hours</p>
                    <p><strong>Status:</strong> ${surgery.status}</p>
                    <p><strong>Priority:</strong> ${surgery.priority}</p>
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: 'Update Status',
            cancelButtonText: 'Close',
            showDenyButton: true,
            denyButtonText: 'Cancel Surgery'
        }).then((result) => {
            if (result.isConfirmed) {
                updateSurgeryStatus(surgery.id);
            } else if (result.isDenied) {
                cancelSurgery(surgery.id);
            }
        });
    }
}

function getDoctorName(doctorId) {
    const doctor = doctors.find(d => d.id === doctorId);
    return doctor ? doctor.name : 'Unknown';
}

function getOTNumber(otId) {
    const ot = operationTheaters.find(ot => ot.id === otId);
    return ot ? ot.number : 'Unknown';
}

function formatDateTime(dateTimeStr) {
    return new Date(dateTimeStr).toLocaleString();
}

async function updateSurgeryStatus(surgeryId) {
    const { value: status } = await Swal.fire({
        title: 'Update Status',
        input: 'select',
        inputOptions: {
            'scheduled': 'Scheduled',
            'in-progress': 'In Progress',
            'completed': 'Completed',
            'cancelled': 'Cancelled'
        },
        inputPlaceholder: 'Select new status',
        showCancelButton: true
    });
    
    if (status) {
        try {
            const surgeryRef = doc(db, 'surgeries', surgeryId);
            await updateDoc(surgeryRef, {
                status: status,
                lastUpdated: serverTimestamp()
            });
            
            Swal.fire('Success', 'Status updated successfully', 'success');
            loadSurgeries();
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        }
    }
}

async function cancelSurgery(surgeryId) {
    const result = await Swal.fire({
        title: 'Cancel Surgery',
        text: 'Are you sure you want to cancel this surgery?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, cancel it'
    });
    
    if (result.isConfirmed) {
        try {
            const surgeryRef = doc(db, 'surgeries', surgeryId);
            await updateDoc(surgeryRef, {
                status: 'cancelled',
                lastUpdated: serverTimestamp()
            });
            
            Swal.fire('Cancelled', 'Surgery has been cancelled', 'success');
            loadSurgeries();
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        }
    }
}

function handleEventDrop(info) {
    updateSurgeryTiming(info.event);
}

function handleEventResize(info) {
    updateSurgeryTiming(info.event);
}

async function updateSurgeryTiming(event) {
    const surgeryId = event.id;
    const newStart = event.start;
    const newEnd = event.end;
    
    try {
        const surgeryRef = doc(db, 'surgeries', surgeryId);
        await updateDoc(surgeryRef, {
            startDateTime: newStart.toISOString(),
            endDateTime: newEnd.toISOString(),
            lastUpdated: serverTimestamp()
        });
        
        Swal.fire('Success', 'Schedule updated successfully', 'success');
        loadSurgeries();
    } catch (error) {
        Swal.fire('Error', error.message, 'error');
        info.revert();
    }
}

function showDashboard() {
    // Create dashboard modal
    const dashboardHtml = `
        <div class="modal fade" id="dashboardModal" tabindex="-1">
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Hospital Dashboard</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <div class="row">
                            <div class="col-md-6">
                                <div class="widget">
                                    <div class="widget-title">Weekly Statistics</div>
                                    <canvas id="weeklyChart"></canvas>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="widget">
                                    <div class="widget-title">OT Utilization</div>
                                    <canvas id="utilizationChart"></canvas>
                                </div>
                            </div>
                        </div>
                        <div class="row mt-3">
                            <div class="col-md-12">
                                <div class="widget">
                                    <div class="widget-title">Doctor Performance</div>
                                    <div id="doctorPerformance"></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    // Add dashboard modal to body if not exists
    if (!document.getElementById('dashboardModal')) {
        document.body.insertAdjacentHTML('beforeend', dashboardHtml);
    }
    
    const dashboardModal = new bootstrap.Modal(document.getElementById('dashboardModal'));
    dashboardModal.show();
    
    // Load charts after modal is shown
    setTimeout(() => {
        loadDashboardCharts();
    }, 500);
}

function loadDashboardCharts() {
    // This would require Chart.js library
    // You can add Chart.js CDN to your HTML
    console.log('Loading dashboard charts...');
}

function showOTDetails(ot) {
    // Show OT details in a modal
    const otSurgeries = surgeries.filter(s => s.otId === ot.id);
    
    Swal.fire({
        title: `OT ${ot.number} Details`,
        html: `
            <div class="text-start">
                <p><strong>Specialization:</strong> ${ot.specialization}</p>
                <p><strong>Equipment:</strong> ${ot.equipment || 'Not specified'}</p>
                <p><strong>Operating Hours:</strong> ${ot.startTime} - ${ot.endTime}</p>
                <p><strong>Today's Surgeries:</strong> ${otSurgeries.length}</p>
                <p><strong>Status:</strong> ${ot.status || 'Active'}</p>
            </div>
        `,
        confirmButtonText: 'Close'
    });
}

function showDoctorDetails(doctor) {
    // Show doctor details in a modal
    const doctorSurgeries = surgeries.filter(s => s.surgeonId === doctor.id);
    const todaySurgeries = doctorSurgeries.filter(s => 
        new Date(s.startDateTime).toDateString() === new Date().toDateString()
    );
    
    Swal.fire({
        title: `Dr. ${doctor.name}`,
        html: `
            <div class="text-start">
                <p><strong>Specialization:</strong> ${doctor.specialization}</p>
                <p><strong>Weekly Hours:</strong> ${doctor.weeklyHours}</p>
                <p><strong>Working Days:</strong> ${doctor.workingDays?.join(', ')}</p>
                <p><strong>Today's Surgeries:</strong> ${todaySurgeries.length}</p>
                <p><strong>Total Surgeries:</strong> ${doctorSurgeries.length}</p>
                <p><strong>Status:</strong> ${checkDoctorAvailability(doctor) ? 'Available' : 'In Surgery'}</p>
            </div>
        `,
        confirmButtonText: 'Close'
    });
}

// Real-time updates
function setupRealtimeListeners() {
    // Listen for surgery changes
    onSnapshot(collection(db, 'surgeries'), (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === 'added' || change.type === 'modified' || change.type === 'removed') {
                loadSurgeries();
            }
        });
    });
    
    // Listen for OT changes
    onSnapshot(collection(db, 'operationTheaters'), (snapshot) => {
        loadOperationTheaters();
    });
    
    // Listen for doctor changes
    onSnapshot(collection(db, 'doctors'), (snapshot) => {
        loadDoctors();
    });
}

// Initialize real-time listeners
setupRealtimeListeners();

// Export functions for debugging
window.debug = {
    getSurgeries: () => surgeries,
    getDoctors: () => doctors,
    getOTs: () => operationTheaters
};
```